const KEY='slotting-v1',APP='slotting-project',FIELDS=['items','locs'],SETTINGS={penalty:'10',speed:'220',rate:'18'};
const TEMPLATES={items:'sku,name,picks,location,size,weight,zone\nPK-100,Packing tape,120,C-03,small,5,general\n',locs:'location,distance,size,level,max weight,zone\nA-01,15,small,waist,20,general\nC-03,90,small,low,20,general\n'};
function samples(){
  const locs=['location,distance,size,level'],levels=['low','waist','high'];
  ['A','B','C','D'].forEach((aisle,a)=>{for(let n=1;n<=6;n++)locs.push(`${aisle}-0${n},${20+a*25+n*6},${n>4?'large':'small'},${levels[n%3]}`)});
  const items=[['PK-100','Packing tape',160,'D-01'],['BX-210','Medium box',310,'C-05','large'],['LB-050','Thermal labels',140,'B-04'],['GL-330','Work gloves',35,'A-01'],['PW-400','Pallet wrap',22,'A-05','large'],['SC-900','Scanner battery',4,'A-02'],['MK-120','Marker',60,'D-02'],['ST-010','Strapping',18,'B-01'],['VF-220','Void fill',190,'D-05','large'],['KN-005','Safety knife',9,'A-04'],['BG-300','Poly bags',95,'C-02'],['CL-110','Cleaning spray',7,'B-02']];
  return{locs:locs.join('\n'),items:['sku,name,picks,location,size',...items.map(i=>[i[0],i[1],i[2],i[3],i[4]||'small'].join(','))].join('\n')};
}
let result=null;
const state=()=>Object.fromEntries([['app',APP],...FIELDS.map(k=>[k,$(k+'Text').value]),...Object.keys(SETTINGS).map(k=>[k,$(k).value])]);
function fill(d){FIELDS.forEach(k=>$(k+'Text').value=str(d&&d[k]));for(const k in SETTINGS)$(k).value=str(d&&d[k],12)||SETTINGS[k];compute()}
function compute(){
  const s=state();store.set(KEY,s);
  result=Slot.plan(s.items,s.locs,{penalty:s.penalty,speed:s.speed,rate:s.rate});render();
}
function render(){
  const r=result;
  showErrors('problems',r.errors);
  $('kpis').replaceChildren(kpi('Walking now, feet a week',fmt(Math.round(r.now))),kpi('After moves',fmt(Math.round(r.next))),kpi('Less walking',r.percent.toFixed(0)+'%'),kpi('Labor saved a year',money(r.dollarsPerYear)));
  replaceContent('rows',(r.moves.length?pageRows('rows',r.moves,render).map(m=>el('tr',null,el('td',null,el('strong',null,m.sku),el('div',{class:'sub'},m.name)),el('td',{class:'n'},fmt(m.picks)),el('td',null,el('strong',null,`${m.from} to ${m.to}`),m.occupant?el('div',{class:'sub'},`${m.occupant} is there now`):el('div',{class:'sub'},'Empty now')),el('td',{class:'n'},m.saved>=0?fmt(Math.round(m.saved)):[el('span',{class:'status warn'},'Makes room'),el('div',{class:'sub'},`${fmt(Math.round(-m.saved))} more`)].reduce((w,c)=>(w.append(c),w),el('div',null))))):[emptyRow(4,r.errors.length?'No moves to show. Resolve the listed data or placement issues.':r.rows.length?'No moves improve this layout under the entered rules.':'Add items and locations on the Data tab, or load the sample warehouse.')]));
  $('csvBtn').disabled=!r.moves.length;
}
const showTab=tabs();
sources(FIELDS,TEMPLATES,compute);
project(APP,state,d=>{fill(d);showTab('resultTab')});
Object.keys(SETTINGS).forEach(k=>$(k).oninput=debounce(compute));
$('runBtn').onclick=()=>{compute();showTab('resultTab');window.scrollTo(0,0)};
$('sampleBtn').onclick=()=>{if(FIELDS.some(k=>$(k+'Text').value.trim())&&!confirm('Replace your data with the samples?'))return;fill(samples());showTab('resultTab');window.scrollTo(0,0);toast('Sample warehouse loaded. It is made up.')};
$('csvBtn').onclick=()=>download('move-list.csv',Slot.exportMoves(result));
$('printBtn').onclick=()=>window.print();
$('newBtn').onclick=()=>{if(confirm('Clear all data from this browser?'))fill(null)};
fill(store.get(KEY));

window.addEventListener('beforeprint',()=>{printAllRows=true;render()});
window.addEventListener('afterprint',()=>{printAllRows=false;render()});
