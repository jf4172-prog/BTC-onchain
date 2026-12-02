#!/usr/bin/env python3
"""Archive canonical Glassnode inputs for the BTC supply-demand dashboard."""

from __future__ import annotations

import datetime as dt
import json
import tempfile
import time
from pathlib import Path

import update_etf_data as glassnode


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "supply-demand-data.json"
OUTPUT_JS = ROOT / "supply-demand-data.js"
ETF_DATA = ROOT / "etf-data.json"


def merge(existing: list[dict], latest: list[dict]) -> list[dict]:
    by_date = {row["date"]: row for row in existing if isinstance(row, dict) and row.get("date")}
    for row in latest:
        by_date[row["date"]] = row
    return [by_date[key] for key in sorted(by_date)]


def write_atomic(path: Path, text: str) -> None:
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        handle.write(text)
        temp_path = Path(handle.name)
    temp_path.replace(path)

def optional_fetch(metric: str, currency: str | None, label: str) -> list[dict]:
    try:
        return glassnode.fetch(metric, currency)
    except Exception as error:
        print(f"{label} update skipped ({type(error).__name__}); preserving archived series", flush=True)
        return []


def main() -> None:
    previous = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    etf_payload = json.loads(ETF_DATA.read_text(encoding="utf-8"))
    etf_rows = [
        {
            "date": row["date"],
            "timestamp": int(dt.datetime.fromisoformat(f'{row["date"]}T00:00:00+00:00').timestamp()),
            "balance_btc": row["total"],
            "complete": True,
        }
        for row in etf_payload.get("datasets", {}).get("btc_holdings", [])
        if row.get("complete") and isinstance(row.get("total"), (int, float))
    ]
    etf_usd_rows = [
        {
            "date": row["date"],
            "timestamp": int(dt.datetime.fromisoformat(f'{row["date"]}T00:00:00+00:00').timestamp()),
            "balance_usd": row["total"],
            "complete": True,
        }
        for row in etf_payload.get("datasets", {}).get("usd_balances", [])
        if row.get("complete") and isinstance(row.get("total"), (int, float))
    ]

    treasury_raw = glassnode.fetch("treasuries/balance_companies", "native")
    treasury_rows = []
    for row in treasury_raw:
        values = row.get("o")
        aggregated = values.get("aggregated") if isinstance(values, dict) else None
        if isinstance(aggregated, (int, float)):
            treasury_rows.append({"date": glassnode.iso_date(int(row["t"])), "timestamp": int(row["t"]), "balance_btc": aggregated})

    time.sleep(glassnode.REQUEST_SPACING_SECONDS)
    treasury_usd_raw = optional_fetch("treasuries/balance_companies", "usd", "Treasury USD")
    treasury_usd_rows = []
    for row in treasury_usd_raw:
        values = row.get("o")
        aggregated = values.get("aggregated") if isinstance(values, dict) else None
        if isinstance(aggregated, (int, float)) and aggregated >= 0:
            treasury_usd_rows.append({"date": glassnode.iso_date(int(row["t"])), "timestamp": int(row["t"]), "balance_usd": aggregated})

    time.sleep(glassnode.REQUEST_SPACING_SECONDS)
    issuance_raw = glassnode.fetch("supply/issued", "native")
    issuance_rows = [
        {"date": glassnode.iso_date(int(row["t"])), "timestamp": int(row["t"]), "issuance_btc": row["v"]}
        for row in issuance_raw
        if isinstance(row.get("v"), (int, float)) and row["v"] >= 0
    ]

    time.sleep(glassnode.REQUEST_SPACING_SECONDS)
    supply_raw = optional_fetch("supply/current", None, "Circulating supply")
    circulating_supply_rows = [
        {"date": glassnode.iso_date(int(row["t"])), "timestamp": int(row["t"]), "supply_btc": row["v"]}
        for row in supply_raw
        if isinstance(row.get("v"), (int, float)) and row["v"] > 0
    ]

    old_treasury = {row["date"]: row.get("balance_btc") for row in previous.get("datasets", {}).get("treasury_balance", [])}
    retrieved_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    revisions = list(previous.get("revision_log", []))
    for row in treasury_rows:
        old = old_treasury.get(row["date"])
        if isinstance(old, (int, float)) and abs(old - row["balance_btc"]) > 1e-9:
            revisions.append({"dataset": "treasury_balance", "date": row["date"], "previous": old, "revised": row["balance_btc"], "detected_at": retrieved_at})
    revisions = revisions[-200:]

    datasets = {
        "etf_balance": merge(previous.get("datasets", {}).get("etf_balance", []), etf_rows),
        "etf_balance_usd": merge(previous.get("datasets", {}).get("etf_balance_usd", []), etf_usd_rows),
        "treasury_balance": merge(previous.get("datasets", {}).get("treasury_balance", []), treasury_rows),
        "treasury_balance_usd": merge(previous.get("datasets", {}).get("treasury_balance_usd", []), treasury_usd_rows),
        "circulating_supply": merge(previous.get("datasets", {}).get("circulating_supply", []), circulating_supply_rows),
        "issuance": merge(previous.get("datasets", {}).get("issuance", []), issuance_rows),
    }
    coverage = {}
    for key, rows in datasets.items():
        coverage[key] = {"start": rows[0]["date"] if rows else None, "end": rows[-1]["date"] if rows else None, "records": len(rows)}

    payload = {
        "schema_version": 1,
        "source": "Glassnode",
        "retrieved_at": retrieved_at,
        "datasets": datasets,
        "coverage": coverage,
        "revision_log": revisions,
        "methodology": {
            "etf": "Glassnode US Spot ETF Balances total; complete synchronized snapshots only.",
            "etf_usd": "Glassnode US Spot ETF Balances total in USD; complete synchronized snapshots only; not official AUM.",
            "treasury": "Glassnode Treasury Balances (Companies) o.aggregated; public-reporting based, not wallet-observed.",
            "treasury_usd": "Glassnode Treasury Balances (Companies) o.aggregated in USD; used directly without BTC-price conversion.",
            "circulating_supply": "Glassnode Current Supply in native BTC; exact-date observations only for institutional supply shares.",
            "issuance": "Glassnode Issuance daily 24h amount in native BTC; no differencing applied.",
            "overlap": "Company treasury reporting and US Spot ETF fund balances are separate reporting categories; no identified product-level overlap. Coverage changes remain a limitation.",
        },
    }
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    write_atomic(OUTPUT, compact + "\n")
    write_atomic(OUTPUT_JS, "window.SUPPLY_DEMAND_DATA=" + compact + ";\n")
    print(json.dumps({"retrieved_at": retrieved_at, "coverage": coverage, "treasury_revisions": len(revisions)}))


if __name__ == "__main__":
    main()
