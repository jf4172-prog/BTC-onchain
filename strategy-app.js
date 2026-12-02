(function(){
  'use strict';
  const payload=window.STRATEGY_DATA,core=window.StrategyCore,NS='http://www.w3.org/2000/svg';
  if(!payload||!core)return;
  const $=id=>document.getElementById(id);
  const svgEl=(name,attrs={})=>{const node=document.createElementNS(NS,name);Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,value));return node};
  const fmtBtc=value=>value===null||!Number.isFinite(value)?'N/A':`${value>=0?'+':''}${new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(value)} BTC`;
  const fmtHold=value=>value===null||!Number.isFinite(value)?'N/A':`${new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(value)} BTC`;
  const fmtUsd=value=>value===null||!Number.isFinite(value)?'N/A':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(value);
  const records=core.ordered(payload.records),coverage=payload.coverage||{},startInput=$('strategyStart'),endInput=$('strategyEnd');
  const visible={purchases:true,holdings:true};
  let mode='monthly',rangePreset='all';

  startInput.min=endInput.min=coverage.start;
  startInput.max=endInput.max=coverage.end;
  startInput.value=coverage.start;
  endInput.value=coverage.end;

  function setMode(next){
    mode=next;
    document.querySelectorAll('[data-strategy-mode]').forEach(button=>button.classList.toggle('active',button.dataset.strategyMode===mode));
  }
  function setPreset(next){
    rangePreset=next;
    document.querySelectorAll('[data-strategy-range]').forEach(button=>button.classList.toggle('active',button.dataset.strategyRange===next));
    $('strategyCustomRange').hidden=next!=='custom';
  }
  function normalizeCustom(){
    let start=startInput.value||coverage.start,end=endInput.value||coverage.end;
    start=start<coverage.start?coverage.start:start>coverage.end?coverage.end:start;
    end=end<coverage.start?coverage.start:end>coverage.end?coverage.end:end;
    if(start>end)[start,end]=[end,start];
    startInput.value=start;endInput.value=end;
  }
  function applyPreset(preset){
    setPreset(preset);
    if(preset!=='custom'){
      const range=core.presetRange(preset,coverage);
      startInput.value=range.start;endInput.value=range.end;
    }
    render();
  }
  function renderRangeMeta(){
    const label=rangePreset==='all'?'All Available History':rangePreset.toUpperCase();
    $('strategyRangeStatus').textContent=`Selected range ${startInput.value} → ${endInput.value} · ${label}`;
    const completeness=coverage.history_complete?'complete history':'available archive; earlier history not confirmed';
    $('strategyCoverage').textContent=`Source coverage ${coverage.start} → ${coverage.end} · ${coverage.records??records.length} records · ${completeness}`;
  }
  function renderKpis(){
    const result=core.periodMetrics(records,startInput.value,endInput.value,coverage);
    $('strategyPurchased').textContent=result.valid?fmtBtc(result.purchased):'N/A';
    $('strategyPurchased').className=!result.valid?'':result.purchased>=0?'sd-positive':'sd-negative';
    $('strategyPurchasedNote').textContent=result.valid?(result.includesNegative?'所选区间净报告增持（含负值调整）':`${result.records} 条报告记录`):'所选区间超出已确认历史覆盖';
    $('strategyHoldings').textContent=result.holding?fmtHold(result.holding.btc_holding):'N/A';
    $('strategyHoldingsDate').textContent=`报告日期 ${result.holding?.date||'N/A'}`;
    const warning=!result.holding?'所选结束日前没有有效持仓报告。':'';
    $('strategyWarning').hidden=!warning;$('strategyWarning').textContent=warning;
  }
  function clear(svg){while(svg.firstChild)svg.removeChild(svg.firstChild)}
  function scale(value,min,max,a,b){return a+(value-min)/(max-min)*(b-a)}
  function label(svg,x,y,value,anchor='middle',className='strategy-axis'){const node=svgEl('text',{x,y,'text-anchor':anchor,class:className});node.textContent=value;svg.appendChild(node)}
  function renderChart(){
    const points=core.aggregate(records,startInput.value,endInput.value,mode),svg=$('strategyChart'),wrap=$('strategyChartWrap'),tip=$('strategyTooltip');
    clear(svg);tip.style.display='none';
    const hasData=points.some(point=>point.purchased!==null||point.holding!==null);
    $('strategyEmpty').hidden=hasData;
    if(!points.length||!hasData)return;
    const width=Math.max(760,wrap.clientWidth),height=wrap.clientHeight,margin={top:24,right:92,bottom:54,left:88},chartWidth=width-margin.left-margin.right,chartHeight=height-margin.top-margin.bottom;
    const domains=core.domains(points,visible),startMs=Date.parse(`${startInput.value}T00:00:00Z`),endMs=Date.parse(`${endInput.value}T00:00:00Z`),span=Math.max(86400000,endMs-startMs);
    const x=date=>margin.left+(Date.parse(`${date}T00:00:00Z`)-startMs)/span*chartWidth;
    const yPurchase=domains.purchases?(value=>scale(value,domains.purchases[0],domains.purchases[1],margin.top+chartHeight,margin.top)):null;
    const yHolding=domains.holdings?(value=>scale(value,domains.holdings[0],domains.holdings[1],margin.top+chartHeight,margin.top)):null;
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    for(let i=0;i<=5;i++){
      const y=margin.top+i*chartHeight/5;
      svg.appendChild(svgEl('line',{x1:margin.left,x2:margin.left+chartWidth,y1:y,y2:y,class:'strategy-grid'}));
      if(domains.purchases)label(svg,margin.left-10,y+4,new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(domains.purchases[1]-i*(domains.purchases[1]-domains.purchases[0])/5),'end');
      if(domains.holdings)label(svg,width-margin.right+10,y+4,new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(domains.holdings[1]-i*(domains.holdings[1]-domains.holdings[0])/5),'start','strategy-axis strategy-axis-right');
    }
    if(yPurchase)svg.appendChild(svgEl('line',{x1:margin.left,x2:margin.left+chartWidth,y1:yPurchase(0),y2:yPurchase(0),class:'strategy-zero'}));
    const barWidth=Math.max(4,Math.min(24,chartWidth/Math.max(points.length,1)*.55));
    points.forEach(point=>{
      if(visible.purchases&&yPurchase&&point.purchased!==null){
        const zero=yPurchase(0),value=yPurchase(point.purchased);
        svg.appendChild(svgEl('rect',{x:x(point.date)-barWidth/2,y:Math.min(zero,value),width:barWidth,height:Math.max(1,Math.abs(zero-value)),class:'strategy-purchase-bar'}));
      }
    });
    if(visible.holdings&&yHolding){
      const holdings=points.filter(point=>point.holding!==null);let path='';
      holdings.forEach((point,index)=>{const xx=x(point.date),yy=yHolding(point.holding);path+=index?`H${xx}V${yy}`:`M${xx},${yy}`});
      if(path)svg.appendChild(svgEl('path',{d:path,class:'strategy-holdings-line'}));
      holdings.forEach(point=>svg.appendChild(svgEl('circle',{cx:x(point.date),cy:yHolding(point.holding),r:point.holdingObserved?3.5:2.5,class:point.holdingObserved?'strategy-holding-dot':'strategy-holding-dot carried'})));
    }
    const ticks=7;
    for(let i=0;i<ticks;i++){
      const ms=startMs+i*span/(ticks-1),date=new Date(ms).toISOString().slice(0,10);
      label(svg,margin.left+i*chartWidth/(ticks-1),height-19,date.slice(0,7));
    }
    points.forEach((point,index)=>{
      const xx=x(point.date),previous=index?x(points[index-1].date):margin.left,next=index<points.length-1?x(points[index+1].date):margin.left+chartWidth,left=(previous+xx)/2,right=(xx+next)/2;
      const hit=svgEl('rect',{x:left,y:margin.top,width:Math.max(2,right-left),height:chartHeight,fill:'transparent'});
      hit.addEventListener('mousemove',event=>{
        const period=mode==='events'?point.date:`${point.start} → ${point.end}`,purchase=point.purchased===null?'No reported event':fmtBtc(point.purchased),holding=point.holding===null?'N/A':fmtHold(point.holding);
        tip.innerHTML=`<b>${period}</b><div class="sd-tip-row"><span>BTC Purchased</span><b>${purchase}</b></div><div class="sd-tip-row"><span>Total Holdings</span><b>${holding}</b></div><div class="sd-tip-row"><span>Holdings date</span><b>${point.holdingDate||'N/A'}${point.holdingObserved?'':' · carried'}</b></div><div class="sd-tip-row"><span>Acquisition Cost</span><b>${fmtUsd(point.acqCost)}</b></div>${point.records>1?`<div>${point.records} disclosed records in this bucket</div>`:''}`;
        tip.style.display='block';const box=wrap.getBoundingClientRect();tip.style.left=`${Math.min(event.clientX-box.left+12,box.width-tip.offsetWidth-4)}px`;tip.style.top=`${Math.max(4,event.clientY-box.top-tip.offsetHeight-12)}px`;
      });
      hit.addEventListener('mouseleave',()=>tip.style.display='none');svg.appendChild(hit);
    });
  }
  function render(){renderRangeMeta();renderKpis();renderChart()}
  document.querySelectorAll('[data-strategy-range]').forEach(button=>button.addEventListener('click',()=>applyPreset(button.dataset.strategyRange)));
  [startInput,endInput].forEach(input=>input.addEventListener('change',()=>{normalizeCustom();setPreset('custom');render()}));
  document.querySelectorAll('[data-strategy-mode]').forEach(button=>button.addEventListener('click',()=>{setMode(button.dataset.strategyMode);renderChart()}));
  document.querySelectorAll('[data-strategy-series]').forEach(button=>button.addEventListener('click',()=>{const key=button.dataset.strategySeries;visible[key]=!visible[key];button.classList.toggle('is-hidden',!visible[key]);renderChart()}));
  window.addEventListener('resize',renderChart);
  setMode('monthly');setPreset('all');render();
})();
