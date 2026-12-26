(function(root){
function parseCSV(text){
  const rows=[];let row=[],cell='',q=false;
  const t=String(text).replace(/^\uFEFF/,'');
  const delim=(t.split('\n')[0]||'').includes('\t')?'\t':',';
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"'&&cell==='')q=true;
    else if(c===delim){row.push(cell);cell=''}
    else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
    else if(c!=='\r')cell+=c}
  row.push(cell);rows.push(row);
  return rows.filter(r=>r.some(x=>x.trim()!==''));
}
function csvCell(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
const toCSV=rows=>rows.map(r=>r.map(csvCell).join(',')).join('\n')+'\n';
/* Map a header row to field names using a list of accepted spellings. */
function records(text,aliases){
  const rows=parseCSV(text);if(rows.length<2)return{error:'Paste a header row and at least one data row.',records:[]};
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const keys=rows[0].map(h=>Object.keys(aliases).find(k=>aliases[k].includes(norm(h)))||null);
  return{keys:keys.filter(Boolean),records:rows.slice(1).map((r,i)=>{const o={line:i+2};keys.forEach((k,j)=>{if(k)o[k]=(r[j]??'').trim()});return o})};
}
const num=v=>{if(v===null||v===undefined)return null;const s=String(v).trim().replace(/^\$/,'').replace(/,(?=\d{3}(\D|$))/g,'');if(s==='')return null;const n=Number(s);return Number.isFinite(n)?n:NaN};
const C={parseCSV,csvCell,toCSV,records,num};
if(typeof module!=='undefined')module.exports=C;else root.Common=C;
})(this);
