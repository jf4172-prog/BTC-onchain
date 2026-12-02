const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'supply-demand.html'),'utf8');
const app=fs.readFileSync(path.join(root,'supply-demand-app.js'),'utf8');
const core=fs.readFileSync(path.join(root,'supply-demand-core.js'),'utf8');

for(const text of [html,app,core])assert.ok(!text.includes('Net Absorption')&&!text.includes('netAbsorption'),'old convention must be fully removed');
assert.ok(html.includes('BTC Net Supply | BTC 净供给'));
assert.ok(html.includes('Issuance − ETF − Treasury'));
assert.ok(app.includes('<span>Net Supply</span>'));
assert.match(app,/value>0\?'sd-negative':value<0\?'sd-positive'/,'positive net supply must be red and negative net supply green');
console.log('Net Supply UI tests passed');
