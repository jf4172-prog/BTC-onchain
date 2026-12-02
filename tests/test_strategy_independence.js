const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const strategy=fs.readFileSync(path.join(root,'strategy-app.js'),'utf8');
const supply=fs.readFileSync(path.join(root,'supply-demand-app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'supply-demand.html'),'utf8');

assert.ok(!strategy.includes("$('sdStart')")&&!strategy.includes("$('sdEnd')"),'Strategy must not read main Supply & Demand dates');
assert.ok(!supply.includes('STRATEGY_DATA'),'main Supply & Demand state must not depend on Strategy data');
for(const id of ['strategyStart','strategyEnd','strategyRangeStatus','strategyCoverage'])assert.ok(html.includes(`id="${id}"`),`missing independent control ${id}`);
for(const preset of ['3m','6m','1y','ytd','all','custom'])assert.ok(html.includes(`data-strategy-range="${preset}"`),`missing ${preset} preset`);
assert.match(html,/class="active" data-strategy-mode="monthly"/,'Monthly must be the default aggregation');
assert.match(html,/class="active" data-strategy-range="all"/,'All must be the default date range');
console.log('Strategy independence tests passed');
