(()=>{
'use strict';
const p=window.MACRO_WATCH_DATA,c=window.MacroWatchCore,$=id=>document.getElementById(id);
$('watchRefresh').onclick=()=>location.replace(location.pathname+'?refresh='+Date.now());
const warning=$('watchWarning');
if(!p?.latest){warning.hidden=false;warning.textContent='Macro Watch bundle unavailable.';return}
const date=(d,opts={month:'short',day:'numeric'})=>d?c.parse(d).toLocaleDateString('en-US',{timeZone:'Asia/Shanghai',...opts}):'—';
const stamp=t=>t?new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Shanghai',hour12:false}).slice(0,17):'—';
$('watchUpdated').innerHTML='Last Checked '+stamp(p.last_checked)+'<br>Last Updated '+stamp(p.last_updated);
function period(m){
 const d=m.reference_period;
 if(!d)return '—';
 if(m.event_id==='gdp')return 'Q'+Math.ceil(+d.slice(5,7)/3)+' '+d.slice(0,4)+(m.estimate?' · '+m.estimate:'');
 if(['claims','fomc_decision'].includes(m.event_id))return (m.event_id==='claims'?'W/E ':'Effective ')+date(d,{month:'short',day:'numeric',year:'numeric'});
 return date(d,{month:'short',year:'numeric'});
}
function fmt(m,v,change=false){
 if(v==null)return '—';
 if(Array.isArray(v))return v.map(x=>x.toFixed(2)).join('–')+'%';
 const unit=m.unit==='%'&&change?' pp':m.unit==='bps'?' bps':m.unit;
 return (change&&v?(v>0?'↑ +':'↓ −'):'')+(change?Math.abs(v):v).toLocaleString('en-US',{minimumFractionDigits:m.unit==='%'?2:0,maximumFractionDigits:2})+unit;
}
const groups={0:'Inflation',6:'Labor Market',10:'Economic Growth',12:'Monetary Policy'};
const notes=(id,day)=>window.MACRO_INSIGHTS?.[id+':'+day]||[];
const forEvent=e=>e?notes(e.event_id,e.release_date):[];
let shown;
const panel=$('insights');
function showInsights(event){
 shown=event;
 const items=forEvent(event);
 panel.hidden=!items.length;
 panel.replaceChildren();
 if(panel.hidden)return;
 const add=(parent,tag,text,cls)=>{
   const node=document.createElement(tag);
   node.textContent=text;
   if(cls)node.className=cls;
   parent.append(node);
   return node;
 };
 const feed=window.MACRO_FEED;
 const overview=feed.overview[event.event_id+':'+event.release_date];
 const intro=add(panel,'div','','note-intro');
 const count=new Set(items.map(p=>p.author)).size;
 add(intro,'b','AI 事件总结 · '+count+' 位作者 · '+items.length+' 条观点');
 add(intro,'p',overview);
 const bar=add(panel,'div','','note-bar');
 const title=add(bar,'h2','作者观点');
 function filter(label,key){
   const select=add(bar,'select','');
   select.setAttribute('aria-label',label);
   select.add(new Option(label,''));
   for(const v of new Set(items.map(p=>p[key])))select.add(new Option(v,v));
   select.onchange=draw;
   return select;
 }
 const author=filter('全部作者','author'),type=filter('全部类型','type');
 const list=add(panel,'div','');
 function card(parent,p){
   const article=add(parent,'article','','note-card');
   add(article,'small',p.author+'　·　'+p.time+'　·　'+p.type);
   add(article,'h3',p.title);
   add(article,'span',p.topic+' · '+(p.rank==='A'?'核心分析':'补充观点'));
   add(article,'p',p.summary,'note-summary');
   if(p.body){
     const body=add(article,'p',p.body,'note-source');
     body.hidden=true;
     const toggle=add(article,'button','展开原文 ＋');
     toggle.setAttribute('aria-expanded','false');
     toggle.onclick=()=>{
       const open=toggle.getAttribute('aria-expanded')!=='true';
       toggle.setAttribute('aria-expanded',String(open));
       body.hidden=!open;
       toggle.textContent=open?'收起原文 −':'展开原文 ＋';
     };
   }
   if(p.url.startsWith('https://x.com/')){
     const link=add(article,'a','在 X 查看 ↗');
     Object.assign(link,{href:p.url,target:'_blank',rel:'noopener noreferrer'});
   }
 }
 function draw(){
   list.replaceChildren();
   const matches=items.filter(p=>(!author.value||author.value===p.author)&&(!type.value||type.value===p.type));
   title.textContent='作者观点摘要 · '+matches.length;
   if(!matches.length){
     add(list,'button','暂无匹配观点，清除筛选').onclick=()=>{author.value=type.value='';draw()};
     return;
   }
   const core=matches.filter(p=>p.rank==='A'),extra=matches.filter(p=>p.rank!=='A');
   const grid=add(list,'div','','note-grid');
   core.forEach(p=>card(grid,p));
   let target=grid;
   if(core.length&&extra.length){
     const more=add(list,'details','');
     add(more,'summary','补充观点 · '+extra.length);
     target=add(more,'div','','note-grid');
   }
   extra.forEach(p=>card(target,p));
 }
 draw();
 add(panel,'small','观点更新至 '+feed.updated+' · UTC+8 · AI 根据作者原文整理，事件总结覆盖全部观点，筛选仅影响下方卡片。');
}
$('snapshot').onclick=e=>{
 const button=e.target.closest('[data-row]');
 if(!button)return;
 const metric=p.latest[button.dataset.row];
 const event=p.events.find(x=>x.event_id===metric.event_id&&x.release_date===metric.released);
 if(!event)return;
 if(event.importance!=='high')$('impactOnly').checked=false;
 document.querySelector('[data-watch-range="Insights"]').click();
 selected=event;
 render(false);
 track.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
 $('watchDetail').scrollIntoView({block:'start'});
};
function snapshot(){
 const today=c.iso(Date.now()),soon=c.iso(Date.now()+7*86400000);
 $('snapshot').innerHTML=p.latest.map((m,i)=>{
 const count=forEvent(p.events.find(e=>e.event_id===m.event_id&&e.release_date===m.released)).length;
 const link=count ? '<button class="note-link" data-row="'+i+'">'+count+' 条 ↗</button>' : '—';
 const ids=m.unit==='bps'?['DFEDTARL','DFEDTARU']:[m.series_id];
 const desc=['All items · NSA','Ex food and energy · NSA','Ex food and energy · SA','Core price index · SA','Core price index · SA','Final demand · NSA','Monthly employment change · SA','Civilian unemployment · SA','Private payrolls · SA','Week ending Saturday · SA','Annualized QoQ · SAAR','Advance retail and food services · SA','After the last two FOMC decisions'][i];
 const links=ids.map((id,j)=>'<a href="https://fred.stlouisfed.org/series/'+id+'" target="_blank" rel="noopener" title="'+desc+' · FRED '+id+'">'+(j?' ↗':m.label)+'</a>').join('');
 return (groups[i]?'<tr class="group"><td colspan="8">'+groups[i]+'</td></tr>':'')+
 `<tr><td>${links}</td><td><b>${fmt(m,m.actual)}</b></td><td title="${m.previous==null?'FRED lacks the October 2025 CPI denominator':''}">${fmt(m,m.previous)}</td><td>${fmt(m,m.change,true)}</td><td>${period(m)}</td><td title="${m.released||''}">${date(m.released)}</td><td title="${m.next_release||''}" class="${m.next_release>=today&&m.next_release<=soon?'soon':''}">${m.next_release&&m.next_release<today?'Awaiting update':date(m.next_release)}</td><td>${link}</td></tr>`;
 }).join('');
}
let mode='This Week',selected;
const track=$('watchTimeline'),future=e=>c.future(e,Date.now());
const status=e=>e.status==='Upcoming'&&!future(e)?(e.metrics.length?'Awaiting Data':'Awaiting confirmation'):e.status;
const clock=e=>e.time_local||'Time TBD · US date';
function detail(e){
 $('watchDetail').hidden=!e;
 if(!e)return;
 const pending=future(e),rows=e.metrics.map(m=>`<tr><td>${m.label}</td><td>${fmt(m,m.previous)}</td><td><b>${pending?'Pending':m.actual==null?'Awaiting Data':fmt(m,m.actual)}</b></td><td>${fmt(m,m.change,true)}</td></tr>`).join('');
 $('watchDetail').innerHTML=`<div class="detail-head"><strong>${e.event_name}</strong> ${e.release_date} · ${clock(e)} · ${e.reference_period?period(e)+' · ':''}${e.importance} · ${status(e)} <a href="${e.official_source_url}" target="_blank" rel="noopener">Official Source ↗</a></div>
 ${rows?'<div class="table-wrap"><table class="snapshot"><thead><tr><th>Indicator</th><th>Previous</th><th>Actual / Latest</th><th>Change</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(!pending&&e.metrics.some(m=>m.actual!=null)?(e.vintage?'<small>FRED vintage · '+e.vintage+'</small>':'<small>Latest Revised Value · FRED</small>'):''):''}
 <div class="research"><div><b>Key Focus</b>${e.key_focus}</div><div><b>Why It Matters</b>${e.why_it_matters}</div><div><b>Related Indicators</b>${e.related_market_indicators.join(', ')}</div></div>`;
}
function render(reset=true){
 const now=Date.now(),today=c.iso(now),high=$('impactOnly').checked;
 warning.hidden=!p.errors.length&&!!p.last_checked&&now-Date.parse(p.last_checked)<36*3600000;
 warning.textContent=warning.hidden?'':'Stale Data · '+(p.errors.join(', ')||'Last successful check over 36 hours ago')+'. Run the macro updater.';
 const events=mode==='Insights'
   ? p.events.filter(e=>forEvent(e).length&&(!high||e.importance==='high'))
   : c.filter(p.events,mode,high,now);
 const next=events.find(future);
 if(reset||!events.includes(selected))selected=c.defaultEvent(events,now);
 let marked=false;
 track.innerHTML=events.map((e,i)=>{
 const marker=mode!=='Insights'&&!marked&&e.release_date>=today;
 if(marker)marked=true;
 return `${marker?'<span class="today">Today</span>':''}<button data-index="${i}" aria-pressed="${e===selected}" class="event-card ${future(e)?'':'past'} ${e===next?'next':''}">
 <span>${date(e.release_date,{weekday:'short',month:'short',day:'numeric'})} · ${clock(e)}</span><strong>${e.event_name}</strong><small>${status(e)} · ${e.importance}${forEvent(e).length?" · "+forEvent(e).length+" 条观点":""}</small></button>`;
 }).join('')+(mode!=='Insights'&&!marked?'<span class="today">Today</span>':'');
 for(const b of track.querySelectorAll('button'))b.onclick=()=>{selected=events[b.dataset.index];render(false)};
 if(reset)track.scrollLeft=Math.max(0,(track.querySelector('[aria-pressed=true]')?.offsetLeft||0)-Math.min(380,track.clientWidth*.35));
 const later=c.filter(p.events,'Upcoming',high,now)[0];
 $('watchHint').innerHTML=next?'':(events.length?'No remaining events. ':'No confirmed events in this view. ')+(later?'Next: '+later.event_name+' · '+date(later.release_date)+' ':'')+(mode!=='Upcoming'?'<button>Upcoming →</button>':'');
 const jump=$('watchHint').querySelector('button');if(jump)jump.onclick=()=>document.querySelector('[data-watch-range="Upcoming"]').click();
 if(mode==='Insights')$('watchHint').textContent=events.length?'':'当前筛选范围内暂无解读';
 detail(selected);
 if(reset||shown!==selected)showInsights(selected);
}
for(const b of document.querySelectorAll('[data-watch-range]'))b.onclick=()=>{
 mode=b.dataset.watchRange;document.querySelectorAll('[data-watch-range]').forEach(x=>x.classList.toggle('active',x===b));render();
};
$('impactOnly').onchange=()=>render();
for(const id of ['back','forward'])$(id).onclick=()=>track.scrollBy({left:(id==='back'?-1:1)*track.clientWidth*.75,behavior:'smooth'});
const lastDay=p.events.map(e=>e.release_date).sort().at(-1);
if(lastDay)$('watchCoverage').textContent='日历最晚收录至 '+lastDay+' · 后续空白不代表没有事件';
snapshot();render();setInterval(()=>{snapshot();render(false)},60000);
})();
