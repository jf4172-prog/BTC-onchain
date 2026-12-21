(function(root){
const DAY=86400000, iso=d=>new Date(+new Date(d)+8*3600000).toISOString().slice(0,10);
const parse=d=>new Date(d+'T00:00:00+08:00');
function bounds(mode,now){
 const today=iso(now), t=Date.parse(today), d=new Date(t);
 if(mode==='Upcoming')return {start:today,end:iso(+new Date(now)+30*DAY)};
 if(mode==='This Month')return {start:today.slice(0,7)+'-01',end:iso(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0))};
 const first=t-(d.getUTCDay()+6)%7*DAY;
 return {start:iso(first),end:iso(first+6*DAY)};
}
const future=(e,now)=>e.utc?Date.parse(e.utc)>=+new Date(now):e.release_date>=iso(now);
function filter(events,mode,high,now){
 const {start,end}=bounds(mode,now);
 return events.filter(e=>e.release_date>=start&&e.release_date<=end&&(!high||e.importance==='high')&&
 (mode!=='Upcoming'||(future(e,now)&&(!e.utc||Date.parse(e.utc)<=+new Date(now)+30*DAY))));
}
const defaultEvent=(events,now)=>events.find(e=>future(e,now))||events.at(-1)||null;
const api={iso,parse,bounds,filter,defaultEvent,future};
if(typeof module==='object')module.exports=api;else root.MacroWatchCore=api;
})(globalThis);
