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
r=S.plan('sku,picks,location\na,1,A1\nb,1,A1\nc,x,A2\nd,1,ZZ',locs);assert.strictEqual(r.rows.length,1);assert.strictEqual(r.errors.length,3);
assert.strictEqual(S.plan('','').rows.length,0);assert(S.plan('a,b\n1,2',locs).errors.length);
const big='location,distance\n'+Array.from({length:500},(_,i)=>`L${i},${i}`).join('\n'),many='sku,picks,location\n'+Array.from({length:250},(_,i)=>`S${i},${i},L${499-i}`).join('\n');
console.time('max size');assert.strictEqual(S.plan(many,big).rows.length,250);console.timeEnd('max size');
console.log('all tests passed');
assert.strictEqual(S.plan('sku,picks,location,size\na,1,A,large','location,distance\nA,5').errors.length,0);
