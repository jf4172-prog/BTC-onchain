#!/usr/bin/env python3
"""Archive Glassnode STH realized price and calculate matched-date STH-MVRV."""

from __future__ import annotations

import datetime as dt
import json
import tempfile
from pathlib import Path

import update_etf_data as glassnode


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "valuation-data.json"
OUTPUT_JS = ROOT / "valuation-data.js"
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


def timestamp_for_date(date: str) -> int:
    return int(dt.datetime.fromisoformat(f"{date}T00:00:00+00:00").timestamp())


def main() -> None:
    previous = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    etf = json.loads(ETF_DATA.read_text(encoding="utf-8"))
    prices = etf.get("datasets", {}).get("btc_price", [])
    realized_raw = glassnode.fetch("market/price_realized_less_155_usd")
    realized = [
        {
            "date": glassnode.iso_date(int(row["t"])),
            "timestamp": int(row["t"]),
            "sth_realized_price_usd": row["v"],
        }
        for row in realized_raw
        if isinstance(row.get("t"), (int, float)) and isinstance(row.get("v"), (int, float)) and row["v"] > 0
    ]

    merged_prices = merge(previous.get("datasets", {}).get("btc_price", []), [
        {
            "date": row["date"],
            "timestamp": int(row.get("timestamp") or timestamp_for_date(row["date"])),
            "price_usd": row["price_usd"],
        }
        for row in prices
        if isinstance(row.get("price_usd"), (int, float))
    ])
    merged_realized = merge(previous.get("datasets", {}).get("sth_realized_price", []), realized)
    price_by_date = {row["date"]: row for row in merged_prices}
    realized_by_date = {row["date"]: row for row in merged_realized}
    matched = []
    for date in sorted(set(price_by_date) & set(realized_by_date)):
        price = price_by_date[date]["price_usd"]
        cost = realized_by_date[date]["sth_realized_price_usd"]
        if not isinstance(price, (int, float)) or not isinstance(cost, (int, float)) or cost <= 0:
            continue
        matched.append({
            "date": date,
            "timestamp": max(price_by_date[date]["timestamp"], realized_by_date[date]["timestamp"]),
            "price_usd": price,
            "sth_realized_price_usd": cost,
            "sth_mvrv": price / cost,
        })

    payload = {
        "schema_version": 1,
        "source": "Glassnode",
        "retrieved_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "methodology": "STH-MVRV = same-date BTC Price / STH Realized Price; no interpolation or forward-fill.",
        "datasets": {
            "btc_price": merged_prices,
            "sth_realized_price": merged_realized,
            "matched": matched,
        },
        "coverage": {
            "btc_price_start": merged_prices[0]["date"] if merged_prices else None,
            "btc_price_end": merged_prices[-1]["date"] if merged_prices else None,
            "sth_realized_price_start": merged_realized[0]["date"] if merged_realized else None,
            "sth_realized_price_end": merged_realized[-1]["date"] if merged_realized else None,
            "sth_mvrv_start": matched[0]["date"] if matched else None,
            "sth_mvrv_end": matched[-1]["date"] if matched else None,
        },
    }
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    write_atomic(OUTPUT, compact + "\n")
    write_atomic(OUTPUT_JS, "window.VALUATION_DATA=" + compact + ";\n")
    print(json.dumps({"retrieved_at": payload["retrieved_at"], **payload["coverage"]}))


if __name__ == "__main__":
    main()
