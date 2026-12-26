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
function storageWarning(){
  if($('storageWarning'))return;
  const warning=el('p',{id:'storageWarning',class:'note',role:'status'},'This browser could not save your work locally. Use Save project before closing the page.');
  document.querySelector('main').prepend(warning);
}
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){storageWarning();return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){storageWarning()}}};
function tabs(onShow){
  const buttons=[...document.querySelectorAll('[role=tab]')];
  buttons.forEach((b,i)=>{b.id='sectionTab'+i;b.setAttribute('aria-controls',b.dataset.tab);const p=$(b.dataset.tab);p.setAttribute('aria-labelledby',b.id);p.tabIndex=0});
  function show(id,focus=true){buttons.forEach(b=>{const on=b.dataset.tab===id;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$(b.dataset.tab).hidden=!on;if(on&&focus)b.focus()});if(onShow)onShow(id)}
  buttons.forEach((b,i)=>{b.onclick=()=>show(b.dataset.tab);b.onkeydown=e=>{
    const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    const j=d?(i+d+buttons.length)%buttons.length:e.key==='Home'?0:e.key==='End'?buttons.length-1:-1;
    if(j>=0){e.preventDefault();show(buttons[j].dataset.tab)}
  }});
  show(buttons[0].dataset.tab,false);return show;
}
function readFile(input,then){
  const f=input.files[0];if(!f)return;
  if(f.size>Common.MAX_TEXT){toast('That file is larger than 5 MiB. Split it into smaller files.');input.value='';return}
  const r=new FileReader();r.onload=()=>then(String(r.result));r.onerror=()=>toast('The file could not be read. Try choosing it again.');r.readAsText(f);input.value='';
}
function debounce(fn,delay=300){let timer;return()=>{clearTimeout(timer);timer=setTimeout(fn,delay)}}
async function copyText(text,target){
  try{if(navigator.clipboard){await navigator.clipboard.writeText(text);toast('Copied. Paste it where you want to use it.');return}}catch(e){}
  const dialog=el('dialog',{'aria-label':'Copy text'}),area=el('textarea',{'aria-label':'Text to copy',readonly:true},text);
  const close=el('button',{onclick:()=>{dialog.close();dialog.remove();if(target)target.focus()}},'Close');
  dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();dialog.remove();if(target)target.focus()});
  dialog.append(el('p',null,'Copy the selected text with your usual Copy command.'),area,close);document.body.append(dialog);dialog.showModal();area.focus();area.select();
  try{if(document.execCommand('copy')){dialog.close();dialog.remove();if(target)target.focus();toast('Copied. Paste it where you want to use it.')}}catch(e){}
}
function showErrors(id,errors){
  $(id).replaceChildren(...(errors.length?[el('div',{class:'note'},'Fix these entries before relying on the results:',el('ul',null,...errors.slice(0,200).map(e=>el('li',null,e))),errors.length>200?el('p',null,'Showing the first 200 of '+errors.length+' errors. ' ,el('button',{onclick:()=>download('input-errors.txt',errors.join('\n'),'text/plain')},'Download all errors')):null)]:[]));
}
/* Wiring for CSV panels and saved projects. */
function sources(keys,templates,changed){
  keys.forEach(k=>{
    $(k+'Text').oninput=debounce(changed);
    $(k+'File').onchange=e=>readFile(e.target,t=>{$(k+'Text').value=t;changed()});
    document.querySelector(`[data-file="${k}"]`).onclick=()=>$(k+'File').click();
    document.querySelector(`[data-template="${k}"]`).onclick=()=>download(k+'-template.csv',templates[k]);
  });
}
function project(name,get,set){
  $('saveBtn').onclick=()=>download(name+'.json',JSON.stringify(get(),null,2),'application/json');
  $('openBtn').onclick=()=>$('openFile').click();
  $('openFile').onchange=e=>readFile(e.target,t=>{let d=null;try{d=JSON.parse(t)}catch(x){}if(!validProject(d,get()))return toast('That file is not a valid saved project from this tool. Your current data was kept.');set(d);toast('Project opened.')});
}
const str=v=>typeof v==='string'?v:'';
const money=n=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmt=n=>{const value=Number(n),text=value.toLocaleString('en-US',{maximumFractionDigits:20});return value!==0&&Number(text.replace(/,/g,''))===0?String(value):text};
const kpi=(k,v)=>el('div',null,el('span',null,k),el('strong',null,v));
const emptyRow=(n,text)=>el('tr',null,el('td',{colspan:n,class:'empty'},text));

/* Make horizontally scrolling tables keyboard reachable. */
document.querySelectorAll('.scroll').forEach((e,i)=>{e.tabIndex=0;e.setAttribute('role','region');e.setAttribute('aria-label',e.closest('section')?.querySelector('h2')?.textContent||'Table '+(i+1))});

function validProject(data,expected){
  if(!data||typeof data!=='object'||Array.isArray(data)||data.app!==expected.app)return false;
  for(const [k,value]of Object.entries(expected)){
    if(k==='services'){
      if(!Array.isArray(data.services)||!data.services.every(v=>v&&typeof v==='object'&&!Array.isArray(v)&&['name','unit','price','minutes','supplies','qty','taxable'].every(f=>v[f]===undefined||typeof v[f]==='string'||(f==='taxable'&&typeof v[f]==='boolean'))))return false;
    }else if(data[k]!==undefined&&typeof data[k]!==typeof value)return false;
    else if(['po','receipt','invoice','items','locs','old','new'].includes(k)&&typeof data[k]!=='string')return false;
  }
  return true;
}
/* Limit displayed rows, while calculation, saved data and exports retain every row. */
const tablePages=new Map();
let printAllRows=false;
function pageRows(id,items,refresh){
  let state=tablePages.get(id);if(!state){state={page:0};tablePages.set(id,state)}
  const pages=Math.max(1,Math.ceil(items.length/100));state.page=Math.min(state.page,pages-1);
  const scroll=$(id).closest('.scroll');
  if(!state.controls&&scroll){state.controls=el('div',{class:'paging no-print','aria-label':'Table pages'});scroll.after(state.controls)}
  const go=p=>{state.page=p;refresh();const focus=state.controls?.querySelector('button:not(:disabled)');if(focus)focus.focus()};
  if(state.controls)state.controls.replaceChildren(...(pages>1?[el('button',{disabled:state.page===0,onclick:()=>go(state.page-1)},'Previous'),el('span',null,'Rows '+(state.page*100+1)+'–'+Math.min(items.length,(state.page+1)*100)+' of '+items.length),el('button',{disabled:state.page===pages-1,onclick:()=>go(state.page+1)},'Next')]:[]));
  return printAllRows?items:items.slice(state.page*100,(state.page+1)*100);
}
function lastTablePage(id,count){const state=tablePages.get(id);if(state)state.page=Math.max(0,Math.floor((count-1)/100))}
function appendChildren(node,children){const f=document.createDocumentFragment();for(const child of children)if(child!==null&&child!==undefined&&child!==false)f.append(child);node.append(f);return node}

function replaceContent(id,children){if(children.length===1&&children[0].querySelector?.('td.empty')){const state=tablePages.get(id);if(state){state.page=0;if(state.controls)state.controls.replaceChildren()}}const fragment=document.createDocumentFragment();for(const child of children)fragment.append(child);$(id).replaceChildren(fragment)}
