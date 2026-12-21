#!/usr/bin/env python3
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
for page in ('index.html','etf.html','valuation.html','supply-demand.html','macro.html'):
    text=(root/page).read_text(encoding='utf-8')
    for ref in re.findall(r'(?:src|href)="([^"]+)"',text):
        if ref.startswith(('http:','https:','#')):
            continue
        target=root/ref.split('?',1)[0]
        if not target.exists():
            raise SystemExit(f'{page}: missing asset {ref}')
payload=json.loads((root/'etf-data.json').read_text(encoding='utf-8'))
required={'net_flow','btc_holdings','usd_balances','btc_price'}
if not required.issubset(payload.get('datasets',{})):
    raise SystemExit('ETF data schema is incomplete')
if 'window.ETF_DATA=' not in (root/'etf-data.js').read_text(encoding='utf-8'):
    raise SystemExit('ETF browser data wrapper is invalid')
valuation=json.loads((root/'valuation-data.json').read_text(encoding='utf-8'))
if not {'btc_price','sth_realized_price','matched'}.issubset(valuation.get('datasets',{})):
    raise SystemExit('Valuation data schema is incomplete')
if 'window.VALUATION_DATA=' not in (root/'valuation-data.js').read_text(encoding='utf-8'):
    raise SystemExit('Valuation browser data wrapper is invalid')
supply_demand=json.loads((root/'supply-demand-data.json').read_text(encoding='utf-8'))
if not {'etf_balance','etf_balance_usd','treasury_balance','treasury_balance_usd','circulating_supply','issuance'}.issubset(supply_demand.get('datasets',{})):
    raise SystemExit('Supply-demand data schema is incomplete')
if 'window.SUPPLY_DEMAND_DATA=' not in (root/'supply-demand-data.js').read_text(encoding='utf-8'):
    raise SystemExit('Supply-demand browser data wrapper is invalid')
strategy=json.loads((root/'strategy-data.json').read_text(encoding='utf-8'))
if not isinstance(strategy.get('records'),list) or not strategy.get('coverage',{}).get('start'):
    raise SystemExit('Strategy data schema is incomplete')
required_strategy_fields={'date','btc_acq','btc_holding'}
if any(not required_strategy_fields.issubset(row) for row in strategy['records']):
    raise SystemExit('Strategy purchase record schema is incomplete')
if 'window.STRATEGY_DATA=' not in (root/'strategy-data.js').read_text(encoding='utf-8'):
    raise SystemExit('Strategy browser data wrapper is invalid')
macro=json.loads((root/'macro-data.json').read_text(encoding='utf-8'))
required_series={'CBBTCUSD','CBETHUSD','SP500','NASDAQ100','DCOILWTICO'}
if macro.get('source') != 'FRED' or {asset.get('series_id') for asset in macro.get('assets',[])} != required_series:
    raise SystemExit('Macro data schema is incomplete')
if any(not asset.get('prices') for asset in macro['assets']):
    raise SystemExit('Macro data bundle contains an asset with no valid history')
if any(not any(row.get('date','').startswith('2025-12') for row in asset['prices']) for asset in macro['assets']):
    raise SystemExit('Macro data bundle is missing a 2025 year-end baseline window')
if any(asset.get('last_checked') is None or asset.get('latest_observation') != asset['prices'][-1]['date'] for asset in macro['assets']):
    raise SystemExit('Macro freshness metadata is incomplete')
if 'window.MACRO_DATA=' not in (root/'macro-data.js').read_text(encoding='utf-8'):
    raise SystemExit('Macro browser data wrapper is invalid')
watch=json.loads((root/'macro-watch-data.json').read_text(encoding='utf-8'))
if not watch.get('events') or any(not {'instance_id','event_id','release_date','status','official_source_url'}.issubset(event) for event in watch['events']):
    raise SystemExit('Macro Watch data schema is incomplete')
if 'window.MACRO_WATCH_DATA=' not in (root/'macro-watch-data.js').read_text(encoding='utf-8'):
    raise SystemExit('Macro Watch browser data wrapper is invalid')
if len(watch.get("latest",[]))!=13 or not watch.get("last_checked") or not watch.get("last_updated"):
    raise SystemExit("Incomplete Watch snapshot")
if len({e["instance_id"] for e in watch["events"]})!=len(watch["events"]):
    raise SystemExit("Duplicate events")
for e in watch["events"]:
    if e["status"]=="Upcoming" and any(m["actual"] is not None for m in e["metrics"]):
        raise SystemExit("Future actual detected")
for name,obj in [('macro-data',macro),('macro-watch-data',watch)]:
    script=(root/(name+'.js')).read_text().strip()
    if json.loads(script.split('=',1)[1].rstrip(';'))!=obj:
        raise SystemExit("Inconsistent JSON and JS: "+name)
print('Static production validation passed: all five pages and data bundles')
