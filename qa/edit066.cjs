const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
for(const dir of ['web/portal','android/app/src/main/assets']){
 const src=fs.readFileSync(path.join(__dirname,'..',dir,'video-ui.js'),'utf8');
 const start=src.indexOf('function editMarkup066('),end=src.indexOf('function backEdit066(',start);
 assert(start>=0&&end>start);
 const ctx=vm.createContext({esc:s=>String(s??''),money:n=>'$'+Math.round(n),p:{id:1,sku:'F005',name:'Tornillo',family:'Fijaciones',brand:'Marca',supplier_id:0,unit_id:1,stock:480,minimum:2,price:50,net:42,gross:50,tax_included:true,cost:20,active:true},s:{families:['Fijaciones'],units:[{id:1,name:'Unidades'}],suppliers:[]}});
 vm.runInContext(src.slice(start,end),ctx);
 const html=vm.runInContext('editMarkup066(p,s)',ctx);
 for(const field of ['sku','bar','name','description','family','brand','supplier','unit','location','active','cost','markup','margin','net','gross','count','minimum','reason','save','photoSlot'])assert(html.includes('id="f66'+field+'"'),field);
 assert(html.includes('19% obligatorio'));
 console.log('PASS editor field coverage',dir);
}
