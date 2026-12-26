(function(root){
const MAX_TEXT=5*1024*1024,MAX_TOTAL=1e12;
/* Delimiters are detected only outside quotes in the first nonblank record. */
function delimiter(t){
  let quoted=false,counts={',':0,';':0,'\t':0};
  for(let i=0;i<t.length;i++){
    const c=t[i];
    if(c==='"'){if(quoted&&t[i+1]==='"')i++;else quoted=!quoted}
    else if(!quoted){
      if(c in counts)counts[c]++;
      if(c==='\r'||c==='\n'){if(Object.values(counts).some(Boolean))break;counts={',':0,';':0,'\t':0}}
    }
  }
  return Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
}
function parseCSV(text){
  const t=String(text??'').replace(/^\uFEFF/,'');
  if(t.length>MAX_TEXT)throw new Error('Input is larger than 5 MiB of text. Split it into smaller files.');
  const delim=delimiter(t),rows=[];
  let row=[],cell='',quoted=false,closed=false,line=1,start=1;
  const fail=why=>{throw new Error('Row '+line+', column '+(row.length+1)+': '+why)};
  const endCell=()=>{row.push(cell);cell='';closed=false};
  const endRow=()=>{endCell();if(row.some(v=>v.trim()!=='')){Object.defineProperty(row,'line',{value:start});rows.push(row)}row=[]};
  for(let i=0;i<t.length;i++){
    const c=t[i];
    if(quoted){
      if(c==='"'){if(t[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}
      else if(c==='\r'||c==='\n'){if(c==='\r'&&t[i+1]==='\n')i++;cell+='\n';line++}
      else cell+=c;
    }else if(c===delim)endCell();
    else if(c==='\r'||c==='\n'){endRow();if(c==='\r'&&t[i+1]==='\n')i++;line++;start=line}
    else if(closed){if(!/[ \t]/.test(c))fail('unexpected text after the closing quote.');}
    else if(c==='"'){if(cell.trim()!=='')fail('a quote inside a value must be escaped as two quotes.');cell='';quoted=true}
    else cell+=c;
  }
  if(quoted)fail('a quoted value has no closing quote.');
  endRow();return rows;
}
function csvCell(v){
  let s=String(v??'');
  if(/^\s*[=+\-@]/.test(s)&&!/^\s*-?\d+(\.\d+)?\s*$/.test(s))s="'"+s;
  return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
const toCSV=rows=>rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
function records(text,aliases){
  let rows;try{rows=parseCSV(text)}catch(e){return{error:e.message,records:[],keys:[]}}
  if(rows.length<2)return{error:'Paste a header row and at least one data row.',records:[],keys:[]};
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,''),seen=new Set(),fields=new Set(),keys=[];
  for(let j=0;j<rows[0].length;j++){
    const h=rows[0][j].trim(),n=norm(h),k=Object.keys(aliases).find(k=>aliases[k].includes(n))||null;
    if(!h||seen.has(n)||(k&&fields.has(k)))return{error:'Row '+rows[0].line+', column '+(j+1)+' ('+(h||'blank header')+'): '+(!h?'give this column a name.':'duplicate column; keep only one column for this field.'),records:[],keys:[]};
    seen.add(n);if(k)fields.add(k);keys.push(k);
  }
  const result=[];
  for(const r of rows.slice(1)){
    if(r.length!==keys.length)return{error:'Row '+r.line+', column '+(Math.min(r.length,keys.length)+1)+': expected '+keys.length+' columns but found '+r.length+'. Quote values containing the file delimiter.',records:[],keys:[]};
    const o={line:r.line};keys.forEach((k,j)=>{if(k)o[k]=r[j].trim()});result.push(o);
  }
  return{keys:keys.filter(Boolean),records:result};
}
/* Dot decimals; comma or space thousands groups. Ambiguous decimal commas are rejected. */
function num(v){
  if(typeof v==='number')return Number.isFinite(v)?v:NaN;
  if(v===null||v===undefined||String(v).trim()==='')return null;
  let s=String(v).trim(),negative=false;
  if(s.startsWith('(')&&s.endsWith(')')){negative=true;s=s.slice(1,-1).trim()}
  s=s.replace(/^([+-]?)[$£€]\s*/,'$1');
  if(negative&&/^[+-]/.test(s))return NaN;
  if(!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:\.\d*)?|\.\d+)$/.test(s))return NaN;
  const n=Number(s.replace(/[, \u00a0\u202f]/g,''))*(negative?-1:1);
  return Number.isFinite(n)&&!(n===0&&/[1-9]/.test(s))?n:NaN;
}
function round(n,places=2){
  if(!Number.isFinite(n))return n;
  const [m,e='0']=String(Math.abs(n)).split('e');
  return Math.sign(n)*Number(Math.round(Number(m+'e'+(+e+places)))+'e-'+places)||0;
}
/* Multiply entered decimals exactly, then round half away from zero to cents. */
function moneyProduct(...values){
  let product=1n,scale=0;
  for(const value of values){
    if(!Number.isFinite(Number(value)))return NaN;
    const [m,e='0']=String(value).split('e'),parts=m.split('.');
    product*=BigInt(parts.join(''));scale+=(parts[1]?.length||0)-Number(e);
  }
  let result;
  if(scale<=2)result=product*10n**BigInt(2-scale);
  else{const div=10n**BigInt(scale-2),sign=product<0n?-1n:1n,abs=product*sign;result=sign*((abs+div/2n)/div)}
  return Number(result)/100;
}

/* Exact decimal ratios preserve half-cent annual differences after pack conversion. */
function ratio(values,divisor=1){
  let numerator=1n,denominator=1n;
  for(const [v,invert]of [...values.map(v=>[v,false]),[divisor,true]]){
    const [m,e='0']=String(v).split('e'),parts=m.split('.'),scale=(parts[1]?.length||0)-Number(e);
    let a=BigInt(parts.join('')),b=1n;if(scale>=0)b=10n**BigInt(scale);else a*=10n**BigInt(-scale);
    if(invert)[a,b]=[b,a];numerator*=a;denominator*=b;
  }
  return[numerator,denominator];
}
function moneyDelta(oldFactors,oldDivisor,newFactors,newDivisor,quantity){
  const [an,ad]=ratio(oldFactors,oldDivisor),[bn,bd]=ratio(newFactors,newDivisor),[qn,qd]=ratio([quantity]);
  const raw=(bn*ad-an*bd)*qn*100n,den=ad*bd*qd,sign=raw<0n?-1n:1n;
  return Number(sign*((raw*sign+den/2n)/den))/100;
}

function issue(value,label,min=0,max=MAX_TOTAL,required=false){
  const n=num(value);
  if(n===null)return required?label+' is required.':null;
  return !Number.isFinite(n)||n<min||n>max?label+' must be a number from '+min+' to '+max+' (use a dot for decimals).':null;
}
const safeAmount=n=>Number.isFinite(n)&&Math.abs(n)<=MAX_TOTAL;
const C={parseCSV,csvCell,toCSV,records,num,round,moneyProduct,moneyDelta,issue,safeAmount,MAX_TEXT,MAX_TOTAL};
if(typeof module!=='undefined')module.exports=C;else root.Common=C;
})(this);
