(function(root){
const C=typeof module!=='undefined'?require('./common.js'):root.Common;
const MAX_ITEMS=600,MAX_LOCS=1200;
const SIZES={small:1,s:1,medium:2,m:2,large:3,l:3};
const ALIASES={sku:['sku','item','itemnumber','part','partnumber','code'],name:['name','description','product','itemname'],
  picks:['picks','picksperweek','weeklypicks','hits','orderlines'],location:['location','currentlocation','bin','slot','loc'],
  size:['size','itemsize','locationsize','binsize'],distance:['distance','distancefeet','feet','distanceft','walk'],level:['level','shelf','shelflevel'],
  weight:['weight','weightlb','pounds','lbs'],maxweight:['maxweight','maxlb','weightlimit'],zone:['zone','group','storagearea','hazardclass']};
function sizeOf(v){const s=String(v||'').trim().toLowerCase();return s===''?1:SIZES[s]||0}
const norm=s=>String(s||'').trim().toUpperCase();
function read(itemText,locText){
  const errors=[],items=[],locs=[],byLoc=new Map();
  if(!String(itemText||'').trim()||!String(locText||'').trim())return{items,locs,errors};
  const l=C.records(locText,ALIASES),i=C.records(itemText,ALIASES);
  if(l.error||i.error)return{items,locs,errors:[...(l.error?['Locations: '+l.error]:[]),...(i.error?['Items: '+i.error]:[])]};
  if(l.records.length>MAX_LOCS||i.records.length>MAX_ITEMS)return{items,locs,errors:['This exact assignment model supports up to '+MAX_ITEMS+' items and '+MAX_LOCS+' locations. No partial plan was made. Split into independent zones before comparing larger warehouses.']};
  const need=(r,keys,label)=>{const m=keys.filter(k=>!r.keys.includes(k));if(m.length)errors.push(`${label}: missing column ${m.join(', ')}.`);return!m.length};
  if(![need(l,['location','distance'],'Locations'),need(i,['sku','picks','location'],'Items')].every(Boolean))return{items,locs,errors};
  for(const x of l.records){
    const id=norm(x.location),d=C.num(x.distance),size=String(x.size||'').trim()?sizeOf(x.size):3,level=String(x.level||'').trim().toLowerCase();
    const bad=[];if(!id)bad.push('column location is required.');const de=C.issue(x.distance,'column distance',0,1e5,true);if(de)bad.push(de);if(!size)bad.push('column size must be small, medium or large.');if(bad.length){errors.push('Locations row '+x.line+': '+bad.join(' '));continue}
    if(byLoc.has(id)){errors.push(`Locations line ${x.line}: ${id} is listed twice.`);continue}
    
    const max=C.num(x.maxweight);
    const me=C.issue(x.maxweight,'column maxweight',0);if(me){errors.push('Locations row '+x.line+': '+me);continue}
    if(level&&!['low','waist','high','bottom','top','middle'].includes(level)){errors.push('Locations row '+x.line+', column level: use low, waist or high.');continue}
    byLoc.set(id,locs.length);locs.push({id,distance:d,size,level,max,zone:norm(x.zone)});
  }
  const used=new Set(),skus=new Set();
  for(const x of i.records){
    const sku=String(x.sku||'').trim(),picks=C.num(x.picks),size=sizeOf(x.size),at=byLoc.get(norm(x.location));
    const fail=why=>errors.push(`Items line ${x.line}${sku?` (${sku})`:''}: ${why} Row left out.`);
    const bad=[];if(!sku)bad.push('column sku is required.');const pe=C.issue(x.picks,'column picks',0,1e7,true);if(pe)bad.push(pe);if(!size)bad.push('column size must be small, medium or large.');if(bad.length){fail(bad.join(' '));continue}
    if(at===undefined){fail(`location "${x.location}" is not in the location list.`);continue}
    if(skus.has(norm(sku))){fail('this SKU is listed twice.');continue}
    if(used.has(at)){fail(`${locs[at].id} already holds another item.`);continue}
    
    
    const weight=C.num(x.weight);
    const we=C.issue(x.weight,'column weight',0);if(we){fail(we);continue}
    skus.add(norm(sku));used.add(at);items.push({sku,name:x.name||'',picks,size,at,weight,zone:norm(x.zone)});
  }
  return{items,locs,errors};
}
/* Hungarian algorithm: cheapest one-to-one assignment of n rows to m columns, n <= m. */
function assign(n,m,cost){
  const u=new Float64Array(n+1),v=new Float64Array(m+1),p=new Int32Array(m+1),way=new Int32Array(m+1);
  for(let i=1;i<=n;i++){
    p[0]=i;let j0=0;const min=new Float64Array(m+1).fill(Infinity),done=new Uint8Array(m+1);
    do{done[j0]=1;const i0=p[j0];let delta=Infinity,j1=0;
      for(let j=1;j<=m;j++)if(!done[j]){const cur=cost(i0-1,j-1)-u[i0]-v[j];if(cur<min[j]){min[j]=cur;way[j]=j0}if(min[j]<delta){delta=min[j];j1=j}}
      for(let j=0;j<=m;j++)if(done[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta;
      j0=j1;
    }while(p[j0]!==0);
    do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0);
  }
  const out=new Int32Array(n);for(let j=1;j<=m;j++)if(p[j])out[p[j]-1]=j-1;return out;
}
/* opts: penalty = extra feet for a low or high shelf, speed = walking feet per minute, rate = hourly labor cost */
function plan(itemText,locText,opts){
  const o=opts||{},penalty=C.num(o.penalty)??0,speed=C.num(o.speed)??220,rate=C.num(o.rate)??0;
  const{items,locs,errors}=read(itemText,locText);
  for(const k of ['penalty','speed','rate']){const e=C.issue(o[k],'column '+k,k==='speed'?Number.MIN_VALUE:0,k==='rate'?1e9:1e6);if(e)errors.push('Settings: '+e)}
  const empty=()=>({rows:[],moves:[],now:0,next:0,saved:0,percent:0,hoursPerWeek:0,dollarsPerYear:0,errors});
  if(errors.length||!items.length||!locs.length)return empty();
  const effort=l=>l.distance+(['low','high','bottom','top'].includes(l.level)?penalty:0);
  /* Round trip from the pack station for every pick. The tiny last term avoids moves that save nothing. */
  /* Size, weight limit and zone are hard rules. A zone (cold, chemical, food) only mixes with itself. */
  const allowed=(it,l)=>it.size<=l.size&&it.zone===l.zone&&(l.max===null||(it.weight!==null&&it.weight<=l.max));
  const maxCost=Math.max(...locs.map(l=>effort(l)))*2*Math.max(...items.map(it=>it.picks));
  const forbidden=(maxCost+1)*(items.length+1);
  const costs=items.map(it=>Float64Array.from(locs,(l,j)=>allowed(it,l)?it.picks*2*effort(l)+(it.at===j?0:1e-6):forbidden));
  let live=items.map((_,i)=>i),spots=locs.map((_,j)=>j),chosen=[];
  for(;;){
    const cost=(i,j)=>costs[live[i]][spots[j]];
    const got=live.length?assign(live.length,spots.length,cost):[];
    const stuck=live.filter((k,i)=>!allowed(items[k],locs[spots[got[i]]]));
    if(!stuck.length){chosen=items.map((it,k)=>{const i=live.indexOf(k);return i<0?it.at:spots[got[i]]});break}
    /* No rule-following spot: leave the item where it is and say so. */
    const k=stuck[0];errors.push(`${items[k].sku}: no free location fits its size, weight and zone. Left in ${locs[items[k].at].id}.`);
    live=live.filter(x=>x!==k);spots=spots.filter(j=>j!==items[k].at);
  }
  for(const it of items)if(!allowed(it,locs[it.at]))errors.push(`${it.sku} is in ${locs[it.at].id} now, which breaks a size, weight or zone rule.`);
  const rows=items.map((it,i)=>{const from=locs[it.at],to=locs[chosen[i]];
    const now=it.picks*2*effort(from),next=it.picks*2*effort(to);
    return{sku:it.sku,name:it.name,picks:it.picks,from:from.id,to:to.id,now,next,saved:now-next,move:it.at!==chosen[i]}});
  const now=rows.reduce((a,r)=>a+r.now,0),next=rows.reduce((a,r)=>a+r.next,0);
  const holder=new Map(rows.map(r=>[r.from,r.sku]));
  const moves=rows.filter(r=>r.move).map(r=>({...r,occupant:holder.get(r.to)||''})).sort((a,b)=>b.saved-a.saved||b.picks-a.picks);
  const hours=(now-next)/speed/60;
  if(items.some(it=>it.weight===null)&&locs.some(l=>l.max!==null))errors.push('Some items have no weight. They can only be assigned to locations without a weight limit; enter weights to check other locations.');
  if(![now,next,hours].every(Number.isFinite)||!C.safeAmount(hours*52*rate)){errors.push('Calculated time or labor totals are too large. Check speed, picks and rate. No plan was produced.');return empty()}
  return{rows,moves,now,next,saved:now-next,percent:now?(now-next)/now*100:0,hoursPerWeek:hours,dollarsPerYear:hours*52*rate,errors};
}
const exportMoves=r=>C.toCSV([['SKU','Name','Picks per week','From','To','Feet saved per week','Destination holds now'],...r.moves.map(m=>[m.sku,m.name,m.picks,m.from,m.to,Math.round(m.saved),m.occupant])]);
const R={plan,assign,exportMoves,MAX_ITEMS,MAX_LOCS};
if(typeof module!=='undefined')module.exports=R;else root.Slot=R;
})(this);
