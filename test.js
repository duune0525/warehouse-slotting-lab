const assert=require('assert'),S=require('./logic.js');
const locs='location,distance,size,level\nA1,10,small,waist\nA2,20,large,waist\nA3,50,large,waist\nA4,12,small,low';
let r=S.plan('sku,picks,location\nfast,100,A3\nslow,1,A1',locs);
assert.strictEqual(r.rows[0].to,'A1');assert.strictEqual(r.now,100*2*50+1*2*10);assert(r.saved>0);
/* A busy small item must not take the only roomy slot a large item needs. */
r=S.plan('sku,picks,location,size\nsmall,50,A1,small\nbig1,40,A2,large\nbig2,30,A3,large',locs);
assert(r.rows.every(x=>!x.sku.startsWith('big')||['A2','A3'].includes(x.to)));assert.strictEqual(r.moves.length,0);assert.strictEqual(r.saved,0);
r=S.plan('sku,picks,location\nx,10,A3',locs,{penalty:100});assert.strictEqual(r.rows[0].to,'A1');
r=S.plan('sku,picks,location\nx,5,A1\ny,5,A2',locs.replace('A2,20','A2,10'));assert.strictEqual(r.moves.length,0,'ties do not cause moves');
/* Exact answer against brute force */
let seed=7;const rnd=n=>(seed=(seed*16807)%2147483647)%n;
for(let t=0;t<200;t++){const n=1+rnd(5),m=n+rnd(3),c=Array.from({length:n},()=>Array.from({length:m},()=>rnd(100)));
  const got=S.assign(n,m,(i,j)=>c[i][j]).reduce((a,j,i)=>a+c[i][j],0);
  let best=1e9;(function go(i,used,sum){if(i===n){best=Math.min(best,sum);return}for(let j=0;j<m;j++)if(!used[j]){used[j]=1;go(i+1,used,sum+c[i][j]);used[j]=0}})(0,[],0);
  assert.strictEqual(got,best)}
r=S.plan('sku,picks,location\na,1,A1\nb,1,A1\nc,x,A2\nd,1,ZZ',locs);assert.strictEqual(r.rows.length,0);assert.strictEqual(r.errors.length,3);
assert.strictEqual(S.plan('','').rows.length,0);assert(S.plan('a,b\n1,2',locs).errors.length);
const big='location,distance\n'+Array.from({length:1200},(_,i)=>`L${i},${i}`).join('\n'),many='sku,picks,location\n'+Array.from({length:600},(_,i)=>`S${i},${i},L${1199-i}`).join('\n');
console.time('max size');assert.strictEqual(S.plan(many,big).rows.length,600);console.timeEnd('max size');
const zl='location,distance,size,max weight,zone\nF1,10,large,20,\nF2,30,large,100,\nH1,50,large,,chem';
let z=S.plan('sku,picks,location,weight,zone\nheavy,90,F2,60,\nsoap,500,H1,5,chem',zl);assert.strictEqual(z.moves.length,0);assert.strictEqual(z.errors.length,0);
z=S.plan('sku,picks,location,zone\nacid,5,F1,chem',zl);assert.strictEqual(z.rows[0].to,'H1');assert(z.errors[0].includes('breaks'));
z=S.plan('sku,picks,location,zone\ncold,5,F1,cold',zl);assert.strictEqual(z.rows[0].to,'F1');assert(z.errors.some(e=>e.includes('no free location')));

assert.strictEqual(S.plan('sku,picks,location,size\na,1,A,large','location,distance\nA,5').errors.length,0);

// Regression coverage added during the release review.
const Common=require('./common.js');
let regressionCases=0;
function regression(name,fn){try{fn();regressionCases++}catch(e){e.message=name+': '+e.message;throw e}}
const aliases={name:['name','description'],qty:['qty','quantity'],price:['price','unitprice']};
regression('quoted delimiters, escaped quotes, BOM, CRLF and blank rows',()=>{
  assert.deepStrictEqual(Common.parseCSV('\uFEFF\r\nname,qty\r\n"Tape, 2"" wide",2\r\n\r\n'),[['name','qty'],['Tape, 2" wide','2']]);
});
regression('semicolon and quoted commas',()=>assert.deepStrictEqual(Common.parseCSV('name;price\r\n"Box, large";"$1,234.50"'),[['name','price'],['Box, large','$1,234.50']]));
regression('tabs inside quotes do not affect delimiter detection',()=>assert.deepStrictEqual(Common.parseCSV('"na\tme",qty\nX,2'),[['na\tme','qty'],['X','2']]));
regression('tab-separated files',()=>assert.strictEqual(Common.records('name\tqty\r\nBox\t3',aliases).records[0].qty,'3'));
regression('multiline fields retain physical row numbers',()=>assert.strictEqual(Common.records('name,qty\r\n"two\r\nlines",2\r\n\r\nX,3',aliases).records[1].line,5));
regression('duplicate headers fail instead of overwriting',()=>assert.match(Common.records('name,qty,quantity\nA,1,9',aliases).error,/column 3.*duplicate/));
regression('duplicate unknown and blank headers are diagnosed',()=>{assert.match(Common.records('name,extra,EXTRA\nA,1,2',aliases).error,/duplicate/);assert.match(Common.records('name,,qty\nA,x,1',aliases).error,/blank header/)});
regression('wrong row widths and malformed quotes are diagnosed',()=>{
  assert.match(Common.records('name,qty\nA,1,2',aliases).error,/Row 2, column 3/);
  assert.match(Common.records('name,qty\nA',aliases).error,/Row 2, column 2/);
  assert.match(Common.records('name,qty\n"A,1',aliases).error,/closing quote/);
  assert.match(Common.records('name,qty\n"A"x,1',aliases).error,/closing quote/);
});
regression('blank input and header-only input',()=>{assert.strictEqual(Common.parseCSV('').length,0);assert(Common.records('name,qty',aliases).error)});
regression('currency symbols and grouped thousands',()=>{
  assert.strictEqual(Common.num('$1,234,567.89'),1234567.89);assert.strictEqual(Common.num('1 234.50'),1234.5);assert.strictEqual(Common.num('£2.50'),2.5);assert.strictEqual(Common.num('1\u00a0234.50'),1234.5);
});
regression('accounting negatives',()=>{assert.strictEqual(Common.num('($1,234.50)'),-1234.5);assert.strictEqual(Common.num('(2.005)'),-2.005)});
regression('blank and invalid numeric formats stay distinct from zero',()=>{
  assert.strictEqual(Common.num(''),null);assert.strictEqual(Common.num('0'),0);
  for(const x of ['1,00','1,2345','1,23,456','1.234,50','0x10','1e8','Infinity','(-1)'])assert(Number.isNaN(Common.num(x)),x);
  assert(Common.issue('','qty',0,100,true));
});
regression('decimal money rounding is symmetric',()=>{
  assert.strictEqual(Common.round(1.005),1.01);assert.strictEqual(Common.round(-1.005),-1.01);assert.strictEqual(Common.round(2.675),2.68);
  assert.strictEqual(Common.moneyProduct(1.005,1),1.01);assert.strictEqual(Common.moneyProduct(-1,.005),-.01);assert.strictEqual(Common.moneyProduct(.1,.05),.01);assert.strictEqual(Common.round(Infinity),Infinity);
});
regression('spreadsheet formulas with leading spaces are neutralized',()=>{
  for(const x of ['=1+1','  =HYPERLINK("x")','\t@SUM(1)',' +cmd'])assert(Common.csvCell(x).startsWith("'")||Common.csvCell(x).startsWith('"\''));
  assert.strictEqual(Common.csvCell(-2.5),'-2.5');assert(Common.toCSV([['a','b']]).endsWith('\r\n'));
});
regression('oversized text fails explicitly',()=>assert.match(Common.records('x'.repeat(Common.MAX_TEXT+1),aliases).error,/5 MiB/));
regression('malformed imports do not pollute object prototypes',()=>{
  const x=Common.records('__proto__,name,qty\nattack,A,1',aliases);assert.strictEqual(x.records[0].name,'A');assert.strictEqual({}.attack,undefined);
});
regression('keyboard tabs, panel labels and safe text rendering',()=>{
  const vm=require('vm'),nodes={};
  class Element{
    constructor(){this.attrs={};this.children=[];this.dataset={}}
    setAttribute(k,v){this.attrs[k]=String(v)}
    append(...kids){this.children.push(...kids)}
    focus(){doc.activeElement=this}
    set innerHTML(v){throw new Error('HTML injection sink used')}
  }
  const buttons=[new Element(),new Element()];buttons.forEach((b,i)=>{b.dataset.tab='p'+i;nodes['p'+i]=new Element()});
  const doc={activeElement:null,getElementById:id=>nodes[id],querySelectorAll:q=>q==='[role=tab]'?buttons:[],createElement:()=>new Element()};
  const context={document:doc,console,setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),context);
  const show=context.tabs();assert.strictEqual(buttons[0].attrs['aria-controls'],'p0');assert.strictEqual(nodes.p0.attrs['aria-labelledby'],'sectionTab0');
  let prevented=false;buttons[0].onkeydown({key:'ArrowRight',preventDefault(){prevented=true}});assert(prevented);assert.strictEqual(doc.activeElement,buttons[1]);assert(nodes.p0.hidden);
  buttons[1].onkeydown({key:'Home',preventDefault(){}});assert.strictEqual(doc.activeElement,buttons[0]);
  buttons[0].onkeydown({key:'End',preventDefault(){}});assert.strictEqual(doc.activeElement,buttons[1]);
  show('p0');assert.strictEqual(doc.activeElement,buttons[0]);
  const malicious='<img src=x onerror="throw 1">';assert.strictEqual(context.el('div',null,malicious).children[0],malicious);
});

regression('required numbers cannot become zero',()=>{
  assert(S.plan('sku,picks,location\na,,A1',locs).errors.some(e=>/picks.*required/.test(e)));assert(S.plan('sku,picks,location\na,1,A','location,distance\nA,').errors.some(e=>/distance.*required/.test(e)));
});
regression('invalid rows cannot free occupied slots',()=>{
  const z=S.plan('sku,picks,location\na,10,A1\nb,x,A2',locs);assert.strictEqual(z.moves.length,0);assert.strictEqual(z.rows.length,0);assert(z.errors.length);
});
regression('unknown weight cannot qualify for a weight limit',()=>{
  const z=S.plan('sku,picks,location\na,100,B','location,distance,max weight\nA,1,100\nB,50,');assert.strictEqual(z.rows[0].to,'B');assert(z.errors.some(e=>e.includes('no weight')));
});
regression('zero load limit is accepted and blocks positive weight',()=>{
  const z=S.plan('sku,picks,location,weight\na,100,B,1','location,distance,maxweight\nA,1,0\nB,50,20');assert.strictEqual(z.rows[0].to,'B');assert.strictEqual(z.errors.length,0);
});
regression('oversized current placement can be repaired without dropping item',()=>{
  const z=S.plan('sku,picks,location,size\na,1,A,large','location,distance,size\nA,1,small\nB,2,large');assert.strictEqual(z.rows[0].to,'B');assert(z.errors.some(e=>e.includes('breaks')));
});
regression('zones match blank zones exactly',()=>{
  const z=S.plan('sku,picks,location,zone\na,1,B,','location,distance,zone\nA,1,cold\nB,10,');assert.strictEqual(z.rows[0].to,'B');assert.strictEqual(z.errors.length,0);
});
regression('high valid walking costs do not beat hard zone rules',()=>{
  const z=S.plan('sku,picks,location,zone\na,10000000,B,cold','location,distance,zone\nA,1,\nB,100000,cold');assert.strictEqual(z.rows[0].to,'B');assert.strictEqual(z.errors.length,0);
});
regression('capacity bounds reject whole input',()=>{
  assert.strictEqual(S.plan(many+'\nEXTRA,1,L0',big).rows.length,0);assert(S.plan(many,big+'\nEXTRA,1').errors.some(e=>e.includes('No partial plan')));
});
regression('semicolon files and number formats',()=>{
  const z=S.plan('sku;picks;location;weight\na;"1,000";B;5','location;distance;maxweight\nA;1;10\nB;20;10');assert.strictEqual(z.rows[0].to,'A');
});
regression('invalid settings and shelf labels have explicit errors',()=>{
  assert.strictEqual(S.plan('sku,picks,location\na,1,A1',locs,{speed:0}).rows.length,0);assert(S.plan('sku,picks,location\na,1,A','location,distance,level\nA,1,hihg').errors.some(e=>e.includes('column level')));
});
regression('CSV export is safe for pasted formulas',()=>assert(S.exportMoves({moves:[{sku:' =1+1',name:'<script>',picks:1,from:'A',to:'B',saved:1,occupant:''}]}).includes("' =1+1")));



regression('saved projects reject wrong field types and preserve long data',()=>{
  const vm=require('vm'),ctx={document:{querySelectorAll:()=>[]}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const expected={app:'test',po:'',services:[]};assert(ctx.validProject({app:'test',po:'x'.repeat(500001),services:[{price:'1',taxable:false}]},expected));
  assert(!ctx.validProject({app:'test',po:1,services:[]},expected));assert(!ctx.validProject({app:'test',po:'',services:[null]},expected));assert(!ctx.validProject({app:'other',po:'',services:[]},expected));
  assert.strictEqual(vm.runInContext('str('+JSON.stringify('x'.repeat(500001))+')',ctx).length,500001);
});
regression('money differences preserve half cents after subtraction and division',()=>{
  assert.strictEqual(Common.moneyDelta([1.01],1,[1.015],1,1),.01);assert.strictEqual(Common.moneyDelta([1.015],1,[1.01],1,1),-.01);assert.strictEqual(Common.moneyDelta([10.1],10,[10.15],10,1),.01);
});
regression('numeric underflow is not accepted as zero',()=>assert(Number.isNaN(Common.num('0.'+'0'.repeat(400)+'1'))));
regression('table pagination retains all rows for printing',()=>{
  const vm=require('vm'),node={closest:()=>null},ctx={document:{querySelectorAll:()=>[],getElementById:()=>node}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const rows=Array.from({length:201},(_,i)=>i);assert.strictEqual(ctx.pageRows('rows',rows,()=>{}).length,100);ctx.lastTablePage('rows',201);assert.strictEqual(ctx.pageRows('rows',rows,()=>{})[0],200);
  vm.runInContext('printAllRows=true',ctx);assert.strictEqual(ctx.pageRows('rows',rows,()=>{}).length,201);
});
async function clipboardChecks(){
  const vm=require('vm'),nodes={},body={children:[],append(n){this.children.push(n)}};
  class Node{
    constructor(tag){this.tag=tag;this.attrs={};this.children=[]}
    setAttribute(k,v){this.attrs[k]=v;if(k==='id')nodes[v]=this}
    append(...kids){this.children.push(...kids);if(this.tag==='textarea')this.value=kids.join('')}
    focus(){doc.activeElement=this}select(){this.selected=true}showModal(){this.open=true}close(){this.open=false}remove(){body.children=body.children.filter(n=>n!==this)}addEventListener(k,fn){(this.events??={})[k]=fn}
  }
  const doc={activeElement:null,querySelectorAll:()=>[],getElementById:id=>nodes[id],createElement:tag=>new Node(tag),body,execCommand:()=>false};nodes.toast=new Node('div');
  const ctx={document:doc,navigator:{clipboard:{writeText:()=>Promise.reject(Error('blocked'))}},setTimeout:()=>0,clearTimeout(){}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const target=new Node('button');await ctx.copyText('Quote\nTotal: $10.00',target);assert.strictEqual(body.children.length,1);const dialog=body.children[0],area=dialog.children.find(n=>n.tag==='textarea');assert(dialog.open);assert(area.selected);assert(area.value.includes('Total: $10.00'));dialog.children.find(n=>n.tag==='button').events.click();assert.strictEqual(doc.activeElement,target);
  body.children=[];ctx.navigator.clipboard=undefined;await ctx.copyText('No API');assert.strictEqual(body.children.length,1);
  body.children=[];ctx.navigator.clipboard={writeText:()=>Promise.resolve()};await ctx.copyText('Copy succeeds');assert.strictEqual(body.children.length,0);
  regressionCases++;
}


regression('storage failure is visible and does not repeatedly add banners',()=>{
  const vm=require('vm'),nodes={},main={children:[],prepend(n){this.children.unshift(n)}};
  class Node{constructor(){this.children=[]}setAttribute(k,v){if(k==='id')nodes[v]=this}append(...kids){this.children.push(...kids)}}
  const ctx={document:{querySelectorAll:()=>[],querySelector:()=>main,getElementById:id=>nodes[id],createElement:()=>new Node()},localStorage:{getItem(){throw Error('blocked')},setItem(){throw Error('full')}}};
  vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);vm.runInContext("store.get('x');store.set('x',{});store.set('x',{})",ctx);
  assert.strictEqual(main.children.length,1);assert(main.children[0].children[0].includes('Save project'));
});
regression('file-size and read failures have clear messages',()=>{
  const vm=require('vm'),toastNode={},ctx={document:{querySelectorAll:()=>[],getElementById:()=>toastNode},Common,setTimeout:()=>0,clearTimeout(){}};let read=false;
  ctx.FileReader=class{readAsText(){read=true;this.onerror()}};
  vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const input={files:[{size:Common.MAX_TEXT+1}],value:'file'};ctx.readFile(input,()=>assert.fail());assert(!read);assert.strictEqual(input.value,'');assert(toastNode.textContent.includes('5 MiB'));
  ctx.readFile({files:[{size:1}],value:'file'},()=>assert.fail());assert(read);assert(toastNode.textContent.includes('could not be read'));
});

regression('finite numeric values remain valid independently of text notation',()=>{assert.strictEqual(Common.num(.0000001),.0000001);assert(Number.isNaN(Common.num(Infinity)))});
clipboardChecks().then(()=>console.log('all tests passed ('+regressionCases+' regression cases plus original cases)'),e=>{console.error(e);process.exitCode=1});
