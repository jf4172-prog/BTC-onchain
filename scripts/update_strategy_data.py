#!/usr/bin/env python3
"""Archive Strategy purchase disclosures from SoSoValue."""

from __future__ import annotations

import datetime as dt
import json
import os
import ssl
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path
from urllib.error import HTTPError


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "strategy-data.json"
OUTPUT_JS = ROOT / "strategy-data.js"
ENV_FILE = ROOT.parents[1] / ".env"
BASE = "https://openapi.sosovalue.com"


def read_api_key() -> str:
    for name in ("SOSO_API_KEY", "SOSOVALUE_API_KEY"):
        value = os.environ.get(name, "").strip()
        if value:
            return value
    for path in (ENV_FILE, ROOT / ".env"):
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith(("SOSO_API_KEY=", "SOSOVALUE_API_KEY=")):
                return line.split("=", 1)[1].strip().strip("\"'")
    raise RuntimeError("SOSO_API_KEY or SOSOVALUE_API_KEY is not configured")


def ssl_context() -> ssl.SSLContext:
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def request(path: str, params: dict | None = None, attempts: int = 4):
    url = BASE + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"x-soso-api-key": read_api_key(), "User-Agent": "btc-onchain-strategy/1.0"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(req, timeout=60, context=ssl_context()) as response:
                payload = json.load(response)
            if isinstance(payload, dict) and payload.get("code") not in (0, "0", None):
                raise RuntimeError(f"SoSoValue error {payload.get('code')}: {payload.get('message')}")
            return payload
        except HTTPError as error:
            if error.code != 429 or attempt == attempts:
                raise
            delay = int(error.headers.get("Retry-After", 10 * attempt))
            time.sleep(delay)
    raise RuntimeError("SoSoValue request failed")


def data_rows(payload) -> list[dict]:
    rows = payload.get("data") if isinstance(payload, dict) else payload
    if isinstance(rows, dict):
        rows = rows.get("list", [])
    if not isinstance(rows, list):
        raise RuntimeError("Unexpected SoSoValue purchase-history response")
    return rows


def number(value, field: str) -> float:
    if isinstance(value, bool) or value is None or value == "":
        raise ValueError(f"Missing {field}")
    parsed = float(value)
    if not (parsed == parsed and abs(parsed) != float("inf")):
        raise ValueError(f"Invalid {field}")
    return parsed


def normalize(row: dict) -> dict:
    date = str(row.get("date", ""))
    dt.date.fromisoformat(date)
    if row.get("ticker") not in (None, "MSTR"):
        raise ValueError("Unexpected ticker")
    return {
        "date": date,
        "ticker": "MSTR",
        "btc_acq": number(row.get("btc_acq"), "btc_acq"),
        "btc_holding": number(row.get("btc_holding"), "btc_holding"),
        "acq_cost": number(row.get("acq_cost"), "acq_cost") if row.get("acq_cost") not in (None, "") else None,
        "avg_btc_cost": number(row.get("avg_btc_cost"), "avg_btc_cost") if row.get("avg_btc_cost") not in (None, "") else None,
    }


def fetch_window(start: dt.date, end: dt.date) -> list[dict]:
    payload = request("/openapi/v1/btc-treasuries/MSTR/purchase-history", {"start_date": start.isoformat(), "end_date": end.isoformat(), "limit": 100})
    rows = data_rows(payload)
    if len(rows) < 100:
        return [normalize(row) for row in rows]
    if start >= end:
        raise RuntimeError(f"Purchase history is truncated at 100 records on {start}")
    midpoint = start + (end - start) // 2
    return fetch_window(start, midpoint) + fetch_window(midpoint + dt.timedelta(days=1), end)


def exact_key(row: dict) -> str:
    return json.dumps(row, sort_keys=True, separators=(",", ":"))


def replace_window(existing: list[dict], latest: list[dict], start: dt.date, end: dt.date) -> list[dict]:
    retained = [row for row in existing if not (start.isoformat() <= row.get("date", "") <= end.isoformat())]
    unique = {exact_key(row): row for row in retained + latest}
    return sorted(unique.values(), key=lambda row: (row["date"], row["btc_holding"], row["btc_acq"], row.get("acq_cost") or 0))


def main() -> None:
    previous = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    today = dt.datetime.now(dt.timezone.utc).date()
    existing = previous.get("records", [])
    if existing:
        start = max(dt.date.fromisoformat(existing[-1]["date"]) - dt.timedelta(days=180), dt.date(2020, 1, 1))
        latest = fetch_window(start, today)
        records = replace_window(existing, latest, start, today)
    else:
        records = []
        for year in range(2020, today.year + 1):
            start, end = dt.date(year, 1, 1), min(dt.date(year, 12, 31), today)
            records = replace_window(records, fetch_window(start, end), start, end)

    snapshot_validation = previous.get("snapshot_validation")
    if not snapshot_validation:
        payload = request("/openapi/v3/instruments/MSTR.US/treasury", {"limit": 100})
        data = payload.get("data", {}) if isinstance(payload, dict) else {}
        treasury = data.get("treasury") or {}
        snapshot_validation = {
            "coin_hold_num": number(treasury.get("coin_hold_num"), "coin_hold_num") if treasury.get("coin_hold_num") not in (None, "") else None,
            "data_update_time": treasury.get("data_update_time"),
            "checked_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        }

    retrieved_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    payload = {
        "schema_version": 1,
        "source": "SoSoValue",
        "retrieved_at": retrieved_at,
        "records": records,
        "coverage": {
            "start": records[0]["date"] if records else None,
            "end": records[-1]["date"] if records else None,
            "records": len(records),
            "history_complete": False,
            "note": "The API returned no MSTR purchase-history records before 2025-01-06; coverage must not be interpreted as complete since inception.",
        },
        "snapshot_validation": snapshot_validation,
        "date_semantics": "SoSoValue labels date as purchase date; disclosures may aggregate purchases over a reporting period and are not assumed to be single-day executions.",
    }
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=ROOT, delete=False) as handle:
        handle.write(compact + "\n"); temp = Path(handle.name)
    temp.replace(OUTPUT)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=ROOT, delete=False) as handle:
        handle.write("window.STRATEGY_DATA=" + compact + ";\n"); temp = Path(handle.name)
    temp.replace(OUTPUT_JS)
    latest_holding = records[-1]["btc_holding"] if records else None
    print(json.dumps({"retrieved_at": retrieved_at, "records": len(records), "coverage": payload["coverage"], "latest_holding": latest_holding, "snapshot_holding": snapshot_validation.get("coin_hold_num")}))


if __name__ == "__main__":
    main()
