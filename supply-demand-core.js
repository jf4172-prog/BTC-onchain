(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.SupplyDemandCore=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const DAY=86400000,finite=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v)),ordered=rows=>[...(rows||[])].sort((a,b)=>a.date.localeCompare(b.date));
  const addDays=(date,days)=>{const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
  const daysBetween=(a,b)=>Math.round((Date.parse(`${b}T00:00:00Z`)-Date.parse(`${a}T00:00:00Z`))/DAY);
  function maps(data){return{etf:new Map(ordered(data.etf_balance).filter(r=>r.complete&&finite(r.balance_btc)).map(r=>[r.date,Number(r.balance_btc)])),treasury:new Map(ordered(data.treasury_balance).filter(r=>finite(r.balance_btc)).map(r=>[r.date,Number(r.balance_btc)])),issuance:new Map(ordered(data.issuance).filter(r=>finite(r.issuance_btc)&&Number(r.issuance_btc)>=0).map(r=>[r.date,Number(r.issuance_btc)]))}}
  function commonDates(m){return[...m.etf.keys()].filter(date=>m.treasury.has(date)).sort()}
  function issuanceSum(m,baselineDate,endDate){const expected=daysBetween(baselineDate,endDate),values=[];for(let i=1;i<=expected;i++){const date=addDays(baselineDate,i);if(!m.issuance.has(date))return{valid:false,missing:date,total:null,count:values.length,expected};values.push(m.issuance.get(date))}return{valid:true,total:values.reduce((a,b)=>a+b,0),count:values.length,expected}}
  function calculateBetween(m,baselineDate,endDate){
    if(!baselineDate||!endDate||baselineDate>=endDate||!m.etf.has(baselineDate)||!m.etf.has(endDate)||!m.treasury.has(baselineDate)||!m.treasury.has(endDate))return{valid:false,reason:'missing-synchronized-snapshots',baselineDate,endDate};
    const issuance=issuanceSum(m,baselineDate,endDate);if(!issuance.valid)return{valid:false,reason:'incomplete-issuance',baselineDate,endDate,missingIssuanceDate:issuance.missing};
    const etfChange=m.etf.get(endDate)-m.etf.get(baselineDate),treasuryChange=m.treasury.get(endDate)-m.treasury.get(baselineDate),netAbsorption=etfChange+treasuryChange-issuance.total;
    return{valid:true,baselineDate,effectiveStart:addDays(baselineDate,1),endDate,etfChange,treasuryChange,issuance:issuance.total,netAbsorption,observations:issuance.count};
  }
  function periodMetrics(data,startDate,endDate){const m=maps(data),common=commonDates(m),baseline=[...common].reverse().find(d=>d<startDate),end=[...common].reverse().find(d=>d<=endDate),result=calculateBetween(m,baseline,end);return{...result,requestedStart:startDate,requestedEnd:endDate,availableStart:common[0]||null,availableEnd:common.at(-1)||null}}
  function rollingSeries(data,startDate,endDate,days){const m=maps(data),common=commonDates(m),rows=[];common.filter(date=>date>=startDate&&date<=endDate).forEach(end=>{const baseline=addDays(end,-days),result=calculateBetween(m,baseline,end);rows.push({...result,date:end,windowStart:addDays(baseline,1),windowEnd:end,days})});return rows}
  function domain(rows,visible){const values=[0];rows.filter(r=>r.valid).forEach(r=>{if(visible.etf)values.push(r.etfChange);if(visible.treasury)values.push(r.treasuryChange);if(visible.issuance)values.push(-r.issuance);if(visible.net)values.push(r.netAbsorption)});let min=Math.min(...values),max=Math.max(...values),span=max-min||1,pad=span*.1;return[min-pad,max+pad]}
  function valueMap(rows,field,complete=false){return new Map(ordered(rows).filter(row=>(!complete||row.complete)&&finite(row[field])).map(row=>[row.date,Number(row[field])]))}
  function institutionalCategory(nativeRows,usdRows,supplyRows,endDate,nativeField,complete=false){
    const native=valueMap(nativeRows,nativeField,complete),usd=valueMap(usdRows,'balance_usd',complete),supply=valueMap(supplyRows,'supply_btc');
    const date=[...native.keys()].filter(key=>key<=endDate&&usd.has(key)&&supply.has(key)).sort().at(-1);
    if(!date)return{valid:false,date:null,btc:null,usd:null,supply:null,share:null};
    const btc=native.get(date),usdBalance=usd.get(date),supplyBtc=supply.get(date);
    return{valid:true,date,btc,usd:usdBalance,supply:supplyBtc,share:btc/supplyBtc*100};
  }
  function institutionalHoldings(data,endDate){
    return{
      etf:institutionalCategory(data.etf_balance,data.etf_balance_usd,data.circulating_supply,endDate,'balance_btc',true),
      treasury:institutionalCategory(data.treasury_balance,data.treasury_balance_usd,data.circulating_supply,endDate,'balance_btc',false),
    };
  }
  return{addDays,daysBetween,maps,commonDates,issuanceSum,calculateBetween,periodMetrics,rollingSeries,domain,valueMap,institutionalCategory,institutionalHoldings};
});
