const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
for(const dir of ['web/portal','android/app/src/main/assets']){
 const src=fs.readFileSync(dir+'/experience.js','utf8').split('const marginHTML=')[0];const c=vm.createContext({});vm.runInContext(src,c);
 const q=(a,b,m,t)=>c.marginQuote(a,b,m,t);
 assert.equal(q(10000,25,'markup',19).total,14875);
 assert.equal(q(10000,20,'margin',19).total,14875);
 assert.equal(q(10000,100,'margin',19),null);
 assert.equal(q(-1,20,'markup',19),null);
 assert.equal(q(NaN,20,'markup',19),null);
}
console.log('QA calculadora: OK');
