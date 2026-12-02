#!/usr/bin/env python3
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
for page in ('index.html','etf.html','valuation.html','supply-demand.html'):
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
print('Static production validation passed: all four pages and data bundles')
