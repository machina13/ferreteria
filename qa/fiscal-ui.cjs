const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
for(const dir of ['web/portal','android/app/src/main/assets']){
 const src=fs.readFileSync(path.join(__dirname,'..',dir,'video-ui.js'),'utf8');
 const a=src.indexOf('function fiscalCard063('),b=src.indexOf('function wireCatalog(',a);
 assert(a>=0&&b>a);
 const ctx=vm.createContext({money:n=>'$'+Math.round(n),esc:s=>String(s??'')});
 vm.runInContext(src.slice(a,b),ctx);
 const p={net:1200,gross:1428,tax:228,cost:1000,purchase_tax:190,purchase_gross:1190,minimum:2,sale_tax_configured:true,sale_tax_labels:['IVA 19%'],purchase_tax_configured:true};
 ctx.p=p;
 const admin=vm.runInContext('fiscalCard063(p,true)',ctx),seller=vm.runInContext('fiscalCard063(p,false)',ctx);
 assert(admin.includes('$1428')&&admin.includes('$228')&&admin.includes('$190')&&admin.includes('$200')&&admin.includes('16,67 %')&&admin.includes('20 %'));
 assert(!seller.includes('Costo neto')&&!seller.includes('Utilidad bruta')&&!seller.includes('Recargo'));
 const preview=vm.runInContext('fiscalPreview063(1000,20,19,19)',ctx);assert(preview.includes('$228')&&preview.includes('$200')&&preview.includes('16,67 %'));
 ctx.p={...p,sale_tax_configured:false,purchase_tax_configured:false,sale_tax_labels:[],tax:0,gross:1200,simulated_sale_gross:1428,simulated_sale_tax:228,simulated_sale_rate:19};
 assert(vm.runInContext('fiscalCard063(p,true)',ctx).includes('Simulación'));
 console.log('PASS fiscal card/preview and role filtering',dir);
}
