(function(root){
const C=typeof module!=='undefined'?require('./common.js'):root.Common;
const MAX_ITEMS=250,MAX_LOCS=500;
const SIZES={small:1,s:1,medium:2,m:2,large:3,l:3};
const ALIASES={sku:['sku','item','itemnumber','part','partnumber','code'],name:['name','description','product','itemname'],
  picks:['picks','picksperweek','weeklypicks','hits','orderlines'],location:['location','currentlocation','bin','slot','loc'],
  size:['size','itemsize','locationsize','binsize'],distance:['distance','distancefeet','feet','distanceft','walk'],level:['level','shelf','shelflevel']};
function sizeOf(v){const s=String(v||'').trim().toLowerCase();return s===''?1:SIZES[s]||0}
const norm=s=>String(s||'').trim().toUpperCase();
function read(itemText,locText){
  const errors=[],items=[],locs=[],byLoc=new Map();
  if(!String(itemText||'').trim()||!String(locText||'').trim())return{items,locs,errors};
  const l=C.records(locText,ALIASES),i=C.records(itemText,ALIASES);
  if(l.error||i.error)return{items,locs,errors:[l.error?'Locations: '+l.error:'Items: '+i.error]};
  const need=(r,keys,label)=>{const m=keys.filter(k=>!r.keys.includes(k));if(m.length)errors.push(`${label}: missing column ${m.join(', ')}.`);return!m.length};
  if(![need(l,['location','distance'],'Locations'),need(i,['sku','picks','location'],'Items')].every(Boolean))return{items,locs,errors};
  for(const x of l.records){
    const id=norm(x.location),d=C.num(x.distance),size=String(x.size||'').trim()?sizeOf(x.size):3,level=String(x.level||'').trim().toLowerCase();
    if(!id||!(d>=0&&d<=1e5)||!size){errors.push(`Locations line ${x.line}: check location, distance or size. Row left out.`);continue}
    if(byLoc.has(id)){errors.push(`Locations line ${x.line}: ${id} is listed twice.`);continue}
    if(locs.length>=MAX_LOCS){errors.push(`Only the first ${MAX_LOCS} locations were read.`);break}
    byLoc.set(id,locs.length);locs.push({id,distance:d,size,level});
  }
  const used=new Set(),skus=new Set();
  for(const x of i.records){
    const sku=String(x.sku||'').trim(),picks=C.num(x.picks),size=sizeOf(x.size),at=byLoc.get(norm(x.location));
    const fail=why=>errors.push(`Items line ${x.line}${sku?` (${sku})`:''}: ${why} Row left out.`);
    if(!sku||!(picks>=0&&picks<=1e7)||!size){fail('check sku, picks or size.');continue}
    if(at===undefined){fail(`location "${x.location}" is not in the location list.`);continue}
    if(skus.has(norm(sku))){fail('this SKU is listed twice.');continue}
    if(used.has(at)){fail(`${locs[at].id} already holds another item.`);continue}
    if(locs[at].size<size){fail(`it is marked bigger than ${locs[at].id}. Fix one of the sizes.`);continue}
    if(items.length>=MAX_ITEMS){errors.push(`Only the first ${MAX_ITEMS} items were read.`);break}
    skus.add(norm(sku));used.add(at);items.push({sku,name:x.name||'',picks,size,at});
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
  const o=opts||{},penalty=Math.max(0,+o.penalty||0),speed=+o.speed>0?+o.speed:220,rate=Math.max(0,+o.rate||0);
  const{items,locs,errors}=read(itemText,locText);
  const effort=l=>l.distance+(['low','high','bottom','top'].includes(l.level)?penalty:0);
  /* Round trip from the pack station for every pick. The tiny last term avoids moves that save nothing. */
  const cost=(i,j)=>items[i].size>locs[j].size?1e15:items[i].picks*2*effort(locs[j])+(items[i].at===j?0:1e-6);
  const chosen=items.length?assign(items.length,locs.length,cost):[];
  const rows=items.map((it,i)=>{const from=locs[it.at],to=locs[chosen[i]];
    const now=it.picks*2*effort(from),next=it.picks*2*effort(to);
    return{sku:it.sku,name:it.name,picks:it.picks,from:from.id,to:to.id,now,next,saved:now-next,move:it.at!==chosen[i]}});
  const now=rows.reduce((a,r)=>a+r.now,0),next=rows.reduce((a,r)=>a+r.next,0);
  const holder=new Map(rows.map(r=>[r.from,r.sku]));
  const moves=rows.filter(r=>r.move).map(r=>({...r,occupant:holder.get(r.to)||''})).sort((a,b)=>b.saved-a.saved||b.picks-a.picks);
  const hours=(now-next)/speed/60;
  return{rows,moves,now,next,saved:now-next,percent:now?(now-next)/now*100:0,hoursPerWeek:hours,dollarsPerYear:hours*52*rate,errors};
}
const exportMoves=r=>C.toCSV([['SKU','Name','Picks per week','From','To','Feet saved per week','Destination holds now'],...r.moves.map(m=>[m.sku,m.name,m.picks,m.from,m.to,Math.round(m.saved),m.occupant])]);
const R={plan,assign,exportMoves,MAX_ITEMS,MAX_LOCS};
if(typeof module!=='undefined')module.exports=R;else root.Slot=R;
})(this);
