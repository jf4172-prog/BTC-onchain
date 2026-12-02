const assert=require('node:assert/strict');
const core=require('../supply-demand-core.js');
const payload=require('../supply-demand-data.json');
const data=payload.datasets,m=core.maps(data),common=core.commonDates(m);
assert.ok(common.length>=2,'at least two synchronized balance snapshots are required');
const start=common[1],end=common.at(-1),period=core.periodMetrics(data,start,end);
assert.ok(period.valid,'available period should calculate');
assert.equal(period.baselineDate,common[0]);
assert.equal(period.etfChange,m.etf.get(period.endDate)-m.etf.get(period.baselineDate));
assert.equal(period.treasuryChange,m.treasury.get(period.endDate)-m.treasury.get(period.baselineDate));
assert.equal(period.netAbsorption,period.etfChange+period.treasuryChange-period.issuance);
assert.ok(period.issuance>0,'issuance is a positive quantity');

const synthetic={etf_balance:[{date:'2026-01-01',balance_btc:100,complete:true},{date:'2026-01-02',balance_btc:90,complete:true}],treasury_balance:[{date:'2026-01-01',balance_btc:50},{date:'2026-01-02',balance_btc:45}],issuance:[{date:'2026-01-02',issuance_btc:2}]};
const negative=core.periodMetrics(synthetic,'2026-01-02','2026-01-02');
assert.equal(negative.etfChange,-10);assert.equal(negative.treasuryChange,-5);assert.equal(negative.netAbsorption,-17);
const missing={...synthetic,issuance:[]};assert.equal(core.periodMetrics(missing,'2026-01-02','2026-01-02').valid,false,'missing issuance must not become zero');

const long={etf_balance:[],treasury_balance:[],issuance:[]};
for(let i=0;i<=31;i++){const date=core.addDays('2026-01-01',i);long.etf_balance.push({date,balance_btc:100+i*2,complete:true});long.treasury_balance.push({date,balance_btc:50-i});if(i>0)long.issuance.push({date,issuance_btc:3})}
const sevenExact=core.rollingSeries(long,'2026-01-08','2026-01-08',7)[0];assert.equal(sevenExact.etfChange,14);assert.equal(sevenExact.treasuryChange,-7);assert.equal(sevenExact.issuance,21);assert.equal(sevenExact.netAbsorption,-14);
const thirtyExact=core.rollingSeries(long,'2026-01-31','2026-01-31',30)[0];assert.equal(thirtyExact.etfChange,60);assert.equal(thirtyExact.treasuryChange,-30);assert.equal(thirtyExact.issuance,90);assert.equal(thirtyExact.netAbsorption,-60);
const mixedDomain=core.domain([negative],{etf:true,treasury:true,issuance:true,net:true});assert.ok(mixedDomain[0]<-17&&mixedDomain[1]>0,'signed chart domain must include negative bars and zero');

for(const days of [1,7,30]){const rows=core.rollingSeries(data,start,end,days);rows.filter(r=>r.valid).forEach(r=>assert.equal(r.netAbsorption,r.etfChange+r.treasuryChange-r.issuance))}
const seven=core.rollingSeries(data,start,end,7).filter(r=>r.valid);if(seven.length)assert.equal(seven[0].observations,7);
const thirty=core.rollingSeries(data,start,end,30).filter(r=>r.valid);if(thirty.length)assert.equal(thirty[0].observations,30);
console.log('Supply-demand core tests passed');
