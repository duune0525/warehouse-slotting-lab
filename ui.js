/* Small shared helpers. All text is set with textContent, so imported data cannot inject HTML. */
const $=id=>document.getElementById(id);
function el(tag,attrs,...kids){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){if(v===null||v===undefined||v===false)continue;
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='class')e.className=v;else if(k==='value')e.value=v;else e.setAttribute(k,v===true?'':v)}
  e.append(...kids.filter(x=>x!==null&&x!==undefined&&x!==false));return e;
}
function svg(tag,attrs,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!==undefined)e.textContent=text;return e}
let toastTimer;
function toast(msg){$('toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',3500)}
function download(name,text,type){
  const a=el('a',{href:URL.createObjectURL(new Blob([text],{type:type||'text/csv'})),download:name});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function tabs(onShow){
  const buttons=[...document.querySelectorAll('[role=tab]')];
  function show(id,focus){buttons.forEach(b=>{const on=b.dataset.tab===id;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$(b.dataset.tab).hidden=!on;if(on&&focus)b.focus()});if(onShow)onShow(id)}
  buttons.forEach((b,i)=>{b.onclick=()=>show(b.dataset.tab);b.onkeydown=e=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(d)show(buttons[(i+d+buttons.length)%buttons.length].dataset.tab,true)}});
  show(buttons[0].dataset.tab);return show;
}
function readFile(input,then){const f=input.files[0];if(!f)return;if(f.size>2e6){toast('That file is larger than 2 MB.');input.value='';return}const r=new FileReader();r.onload=()=>then(String(r.result));r.readAsText(f);input.value=''}
/* Wiring for CSV panels and saved projects. */
function sources(keys,templates,changed){
  keys.forEach(k=>{
    $(k+'Text').oninput=changed;
    $(k+'File').onchange=e=>readFile(e.target,t=>{$(k+'Text').value=t;changed()});
    document.querySelector(`[data-file="${k}"]`).onclick=()=>$(k+'File').click();
    document.querySelector(`[data-template="${k}"]`).onclick=()=>download(k+'-template.csv',templates[k]);
  });
}
function project(name,get,set){
  $('saveBtn').onclick=()=>download(name+'.json',JSON.stringify(get(),null,2),'application/json');
  $('openBtn').onclick=()=>$('openFile').click();
  $('openFile').onchange=e=>readFile(e.target,t=>{let d=null;try{d=JSON.parse(t)}catch(x){}if(!d||d.app!==name)return toast('That file is not a saved project from this tool.');set(d);toast('Project opened.')});
}
const str=(v,max)=>typeof v==='string'?v.slice(0,max||400000):'';
const money=n=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const kpi=(k,v)=>el('div',null,el('span',null,k),el('strong',null,v));
const emptyRow=(n,text)=>el('tr',null,el('td',{colspan:n,class:'empty'},text));
