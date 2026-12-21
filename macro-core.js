(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MacroCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const dayMs=86400000;
  const parse=value=>new Date(`${value}T00:00:00Z`);
  const iso=value=>value.toISOString().slice(0,10);
  const onOrBefore=(rows,target)=>{for(let i=rows.length-1;i>=0;i--)if(rows[i].date<=target&&Number.isFinite(rows[i].close))return rows[i];return null};
  const returnPct=(latest,base)=>latest&&base&&base.close>0?(latest.close/base.close-1)*100:null;
  function monthBefore(date){const d=parse(date),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return iso(d)}
  function summary(rows,year){
    const valid=rows.filter(r=>Number.isFinite(r.close)).sort((a,b)=>a.date.localeCompare(b.date)),latest=valid.at(-1)||null;
    if(!latest)return {latest:null,oneDay:null,oneWeek:null,oneMonth:null,ytd:null};
    return {latest,oneDay:returnPct(latest,valid.at(-2)),oneWeek:returnPct(latest,onOrBefore(valid,iso(new Date(parse(latest.date).getTime()-7*dayMs)))),oneMonth:returnPct(latest,onOrBefore(valid,monthBefore(latest.date))),ytd:returnPct(latest,onOrBefore(valid,`${year-1}-12-31`))};
  }
  function rangeDates(end,preset,year){
    if(preset==='YTD')return {start:`${year-1}-12-31`,end};
    const months={1:1,3:3,6:6}[parseInt(preset,10)],d=parse(end);d.setUTCMonth(d.getUTCMonth()-months);return {start:iso(d),end};
  }
  function seriesFor(rows,start,end,calendar='daily'){
    const valid=rows.filter(r=>Number.isFinite(r.close)).sort((a,b)=>a.date.localeCompare(b.date)),base=onOrBefore(valid,start);
    if(!base)return {base:null,points:[]};
    const latest=valid.at(-1).date,seriesEnd=latest<end?latest:end,byDate=new Map(valid.map(r=>[r.date,r.close])),points=[];let cursor=parse(start),last=base.close;
    while(iso(cursor)<=seriesEnd){const date=iso(cursor),fresh=byDate.has(date),weekend=[0,6].includes(cursor.getUTCDay());if(fresh)last=byDate.get(date);if(fresh||(calendar==='business'&&weekend))points.push({date,value:(last/base.close-1)*100,carried:!fresh});cursor=new Date(cursor.getTime()+dayMs)}
    return {base,points};
  }
  function commonObservationDate(assets,start,end){
    if(!assets.length)return null;const sets=assets.map(a=>new Set(a.prices.filter(r=>r.date>=start&&r.date<=end&&Number.isFinite(r.close)).map(r=>r.date)));return [...sets[0]].filter(date=>sets.every(set=>set.has(date))).sort().at(-1)||null;
  }
  function chart(payload,start,end,visible){
    const selected=payload.assets.filter(a=>visible.has(a.series_id)),rankingDate=commonObservationDate(selected,start,end);return selected.map(asset=>{const result=seriesFor(asset.prices,start,end,asset.category==='Crypto'?'daily':'business'),rankingPrice=rankingDate?onOrBefore(asset.prices,rankingDate):null;return {...asset,...result,rankingDate,periodReturn:returnPct(rankingPrice,result.base)}});
  }
  return {onOrBefore,summary,rangeDates,seriesFor,commonObservationDate,chart,monthBefore};
});
