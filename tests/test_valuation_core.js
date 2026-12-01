const assert=require('node:assert/strict');
const core=require('../valuation-core.js');
const payload=require('../valuation-data.json');

const rows=core.calculate(payload.datasets.btc_price,payload.datasets.sth_realized_price);
assert.ok(rows.length>0,'valuation history must not be empty');
const matched=rows.filter(row=>row.mvrv!==null);
assert.ok(matched.length>0,'matched STH-MVRV history must not be empty');
matched.forEach(row=>assert.ok(Math.abs(row.mvrv-row.priceUsd/row.realizedUsd)<1e-12));
assert.equal(core.latestValid(rows,'realizedUsd').date,payload.coverage.sth_realized_price_end);
assert.equal(core.latestValid(rows,'mvrv').date,payload.coverage.sth_mvrv_end);
const missing=core.calculate([{date:'2026-01-01',price_usd:100}],[]);
assert.equal(missing.length,0,'missing realized price must not produce a ratio');
const invalid=core.calculate([{date:'2026-01-01',price_usd:100}],[{date:'2026-01-01',sth_realized_price_usd:0}]);
assert.equal(invalid.length,0,'zero denominator must not produce a ratio');
const d=core.domains(matched.slice(-5),{price:false,realized:false,mvrv:true,reference:true});
assert.equal(d.usd,null);assert.ok(d.ratio[0]<1&&d.ratio[1]>1,'reference line must remain visible');
console.log('Valuation core tests passed');
