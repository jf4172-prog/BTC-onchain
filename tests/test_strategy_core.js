const assert=require('node:assert/strict');
const core=require('../strategy-core.js');

const rows=[
  {date:'2026-01-05',btc_acq:100,btc_holding:500000,acq_cost:9000000},
  {date:'2026-01-12',btc_acq:50,btc_holding:500050,acq_cost:4500000},
  {date:'2026-01-12',btc_acq:25,btc_holding:500075,acq_cost:2250000},
  {date:'2026-01-19',btc_acq:-10,btc_holding:500065,acq_cost:null},
  {date:'2026-02-02',btc_acq:40,btc_holding:500105,acq_cost:3800000},
];
const incomplete={history_complete:false};

const metrics=core.periodMetrics(rows,'2026-01-10','2026-01-31',incomplete);
assert.equal(metrics.valid,true);
assert.equal(metrics.purchased,65,'net reported purchases must include negative adjustments');
assert.equal(metrics.records,3,'same-date disclosures must remain distinct records');
assert.equal(metrics.holding.btc_holding,500065,'ending holding is latest report on or before end date');
assert.equal(metrics.includesNegative,true);

const events=core.aggregate(rows,'2026-01-01','2026-01-31','events');
assert.deepEqual(events.map(row=>row.date),['2026-01-05','2026-01-12','2026-01-19']);
assert.equal(events[1].records,2);
assert.equal(events[1].purchased,75,'same-date records aggregate only for chart rendering');
assert.equal(events[1].events.length,2,'underlying same-date records are retained');

const weekly=core.aggregate(rows,'2026-01-01','2026-01-31','weekly');
const monthly=core.aggregate(rows,'2026-01-01','2026-01-31','monthly');
const sum=series=>series.reduce((total,row)=>total+(row.purchased??0),0);
assert.equal(sum(weekly),165);
assert.equal(sum(monthly),165);
assert.equal(monthly[0].holding,500065,'holdings use the last report, not a sum');
assert.equal(monthly[0].records,4);
assert.equal(sum(core.aggregate(rows,'2026-01-10','2026-01-31','weekly')),65,'events outside range must be excluded');

assert.equal(core.defaultMode('2026-01-01','2026-03-31'),'events');
assert.equal(core.defaultMode('2026-01-01','2026-12-31'),'weekly');
assert.equal(core.defaultMode('2025-01-01','2026-12-31'),'monthly');
assert.equal(core.periodMetrics(rows,'2025-01-01','2025-12-31',incomplete).valid,false,'uncovered empty history must be N/A');
assert.equal(core.periodMetrics(rows,'2026-01-20','2026-01-31',{start:'2026-01-05',end:'2026-02-02',history_complete:false}).purchased,0,'covered gaps are valid zero-purchase periods');
assert.equal(core.latestHolding(rows,'2026-01-18').btc_holding,500075);

const coverage={start:'2025-01-06',end:'2026-11-30'};
assert.deepEqual(core.presetRange('all',coverage),coverage);
assert.deepEqual(core.presetRange('3m',coverage),{start:'2026-09-01',end:'2026-11-30'});
assert.deepEqual(core.presetRange('6m',coverage),{start:'2026-06-01',end:'2026-11-30'});
assert.deepEqual(core.presetRange('1y',coverage),{start:'2025-12-01',end:'2026-11-30'});
assert.deepEqual(core.presetRange('ytd',coverage),{start:'2026-01-01',end:'2026-11-30'});

const purchaseDomain=core.domains(events,{purchases:true,holdings:false}).purchases;
assert.ok(purchaseDomain[0]<0&&purchaseDomain[1]>75,'purchase domain must include zero and signed values');
console.log('Strategy core tests passed');
