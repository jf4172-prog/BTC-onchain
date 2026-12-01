(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.ValuationCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
  const ordered=rows=>[...(rows||[])].sort((a,b)=>a.date.localeCompare(b.date));
  function calculate(priceRows,realizedRows){
    const prices=new Map(ordered(priceRows).filter(r=>finite(r.price_usd)).map(r=>[r.date,r]));
    return ordered(realizedRows).filter(r=>finite(r.sth_realized_price_usd)&&Number(r.sth_realized_price_usd)>0).map(r=>{
      const p=prices.get(r.date),price=p?Number(p.price_usd):null,cost=Number(r.sth_realized_price_usd);
      return{date:r.date,timestamp:Math.max(Number(p?.timestamp||0),Number(r.timestamp||0)),priceUsd:price,realizedUsd:cost,mvrv:price===null?null:price/cost};
    });
  }
  function latestValid(rows,key){return[...ordered(rows)].reverse().find(row=>finite(row[key]))||null}
  function filterRange(rows,start,end){return ordered(rows).filter(row=>row.date>=start&&row.date<=end)}
  function paddedDomain(values,include){
    const valid=values.filter(finite).map(Number);if(finite(include))valid.push(Number(include));if(!valid.length)return null;
    let min=Math.min(...valid),max=Math.max(...valid);const span=max-min||Math.max(Math.abs(max)*.05,1),pad=span*.1;return[min-pad,max+pad];
  }
  function domains(rows,visible){
    const usd=[],ratio=[];rows.forEach(row=>{if(visible.price&&finite(row.priceUsd))usd.push(row.priceUsd);if(visible.realized&&finite(row.realizedUsd))usd.push(row.realizedUsd);if(visible.mvrv&&finite(row.mvrv))ratio.push(row.mvrv)});
    return{usd:paddedDomain(usd),ratio:paddedDomain(ratio,visible.reference?1:null)};
  }
  return{calculate,latestValid,filterRange,paddedDomain,domains};
});
