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
assert.equal(period.netSupply,period.issuance-period.etfChange-period.treasuryChange);
assert.ok(period.issuance>0,'issuance is a positive quantity');

const synthetic={etf_balance:[{date:'2026-01-01',balance_btc:100,complete:true},{date:'2026-01-02',balance_btc:90,complete:true}],treasury_balance:[{date:'2026-01-01',balance_btc:50},{date:'2026-01-02',balance_btc:45}],issuance:[{date:'2026-01-02',issuance_btc:2}]};
const negative=core.periodMetrics(synthetic,'2026-01-02','2026-01-02');
assert.equal(negative.etfChange,-10);assert.equal(negative.treasuryChange,-5);assert.equal(negative.netSupply,17);
const missing={...synthetic,issuance:[]};assert.equal(core.periodMetrics(missing,'2026-01-02','2026-01-02').valid,false,'missing issuance must not become zero');
const example=core.periodMetrics({
  etf_balance:[{date:'2026-01-01',balance_btc:100000,complete:true},{date:'2026-01-02',balance_btc:50716,complete:true}],
  treasury_balance:[{date:'2026-01-01',balance_btc:1000},{date:'2026-01-02',balance_btc:1457}],
  issuance:[{date:'2026-01-02',issuance_btc:4263}],
},'2026-01-02','2026-01-02');
assert.equal(example.netSupply,53090,'signed holdings reductions must increase net supply');
const absorbed=core.periodMetrics({
  etf_balance:[{date:'2026-01-01',balance_btc:1000,complete:true},{date:'2026-01-02',balance_btc:1200,complete:true}],
  treasury_balance:[{date:'2026-01-01',balance_btc:500},{date:'2026-01-02',balance_btc:550}],
  issuance:[{date:'2026-01-02',issuance_btc:100}],
},'2026-01-02','2026-01-02');
assert.equal(absorbed.netSupply,-150,'institutional accumulation above issuance must produce negative net supply');

const institutionalData={
  etf_balance:[{date:'2026-01-01',balance_btc:100,complete:true},{date:'2026-01-02',balance_btc:110,complete:true}],
  etf_balance_usd:[{date:'2026-01-01',balance_usd:6000000,complete:true},{date:'2026-01-02',balance_usd:6600000,complete:true}],
  treasury_balance:[{date:'2026-01-01',balance_btc:50},{date:'2026-01-02',balance_btc:55}],
  treasury_balance_usd:[{date:'2026-01-01',balance_usd:3000000},{date:'2026-01-02',balance_usd:3300000}],
  circulating_supply:[{date:'2026-01-01',supply_btc:20000000},{date:'2026-01-02',supply_btc:20000010}],
};
const holdings=core.institutionalHoldings(institutionalData,'2026-01-02');
assert.equal(holdings.etf.date,'2026-01-02');assert.equal(holdings.etf.btc,110);assert.equal(holdings.etf.usd,6600000);
assert.equal(holdings.etf.share,110/20000010*100);
assert.equal(holdings.treasury.date,'2026-01-02');assert.equal(holdings.treasury.btc,55);assert.equal(holdings.treasury.usd,3300000);
assert.deepEqual(core.institutionalHoldings(institutionalData,'2026-01-01'),core.institutionalHoldings(institutionalData,'2026-01-01'),'holdings depend only on end date');
const mismatched={...institutionalData,etf_balance_usd:[{date:'2026-01-01',balance_usd:6000000,complete:true}]};
assert.equal(core.institutionalHoldings(mismatched,'2026-01-02').etf.date,'2026-01-01','must use latest common exact date');
const noExactSupply={...institutionalData,circulating_supply:[{date:'2025-12-31',supply_btc:20000000}]};
assert.equal(core.institutionalHoldings(noExactSupply,'2026-01-02').etf.valid,false,'must not carry forward circulating supply');

const long={etf_balance:[],treasury_balance:[],issuance:[]};
for(let i=0;i<=31;i++){const date=core.addDays('2026-01-01',i);long.etf_balance.push({date,balance_btc:100+i*2,complete:true});long.treasury_balance.push({date,balance_btc:50-i});if(i>0)long.issuance.push({date,issuance_btc:3})}
const sevenExact=core.rollingSeries(long,'2026-01-08','2026-01-08',7)[0];assert.equal(sevenExact.etfChange,14);assert.equal(sevenExact.treasuryChange,-7);assert.equal(sevenExact.issuance,21);assert.equal(sevenExact.netSupply,14);
const thirtyExact=core.rollingSeries(long,'2026-01-31','2026-01-31',30)[0];assert.equal(thirtyExact.etfChange,60);assert.equal(thirtyExact.treasuryChange,-30);assert.equal(thirtyExact.issuance,90);assert.equal(thirtyExact.netSupply,60);
const mixedDomain=core.domain([negative],{etf:true,treasury:true,issuance:true,net:true});assert.ok(mixedDomain[0]<-10&&mixedDomain[1]>17,'signed chart domain must include bars, net supply, and zero');

for(const days of [1,7,30]){const rows=core.rollingSeries(data,start,end,days);rows.filter(r=>r.valid).forEach(r=>assert.equal(r.netSupply,r.issuance-r.etfChange-r.treasuryChange))}
const seven=core.rollingSeries(data,start,end,7).filter(r=>r.valid);if(seven.length)assert.equal(seven[0].observations,7);
const thirty=core.rollingSeries(data,start,end,30).filter(r=>r.valid);if(thirty.length)assert.equal(thirty[0].observations,30);
const liveHoldings=core.institutionalHoldings(data,end);assert.ok(liveHoldings.etf.valid&&liveHoldings.treasury.valid,'archived institutional datasets must have synchronized observations');
console.log('Supply-demand core tests passed');
