const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto').webcrypto;
const src=fs.readFileSync(require('path').join(__dirname,'../android/app/src/main/assets/app.js'),'utf8');
const storage=new Map();
const initial={uid:6,name:'Caja QA aislada',cash:true,admin:false,products:[{id:1,name:'Martillo',sku:'F001',bar:'F001',stock:7,available:7,gross:7990,price:7990,net:7990,cost:3000,active:true,minimum:2}],tickets:[],methods:[{id:1,name:'Efectivo',cash:true}],rows:[],ops:[],archives:{}};
function get(k,d){return JSON.parse(storage.get(k)||JSON.stringify(d))}
function put(k,v){storage.set(k,JSON.stringify(v))}
let context;
function load(){
 const elems={},calls=[],alerts=[],timers=[],listeners={};
 function el(id){return elems[id]??=( {id,value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,open:false,dataset:{},setAttribute(k,v){this[k]=v},openPage(){this.open=true},close(){this.open=false;if(this.onclose)this.onclose()},appendChild(){}} )}
 context=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},console,crypto,TextEncoder,Date,JSON,Intl,Map,Set,Number,Array,Object,String,Promise,Error,setTimeout,clearTimeout,setInterval:f=>timers.push(f),addEventListener:(n,f)=>listeners[n]=f,prompt:()=> '654321',confirm:()=>true,alert:m=>alerts.push(m),calls,alerts,timers,listeners});
 context.window=context;
 context.AurisUI={notice:m=>alerts.push(m),confirm:async()=>context.accept!==false,prompt:async()=>{throw Error('No debe solicitar PIN')}};
 context.Caja={
  read:()=>JSON.stringify(get('db',{})),save:s=>put('db',JSON.parse(s)),mode:()=>get('mode','public'),previousMode:()=>get('previous','public'),
  select(v){if(!['public','local','offline'].includes(v))return false;if(v!=='offline')put('previous',v);else if(this.mode()!=='offline')put('previous',this.mode());put('mode',v);return true},
  hasNetwork:()=>get('network',true),
  rpc(id,s){
   const [op,d]=JSON.parse(s).params.args;calls.push([op,d]);assert.notEqual(this.mode(),'offline','unexpected RPC during manual offline');assert(this.hasNetwork(),'unexpected RPC without network');
   let snap=get('snapshot',initial),answer;
   if(op==='mobile_snapshot')answer=snap;
   else{
    if(op==='mobile_sale'){
     const lines=d.items.map(i=>({...i,total:i.gross*i.qty,net:i.net*i.qty}));
     snap.tickets.push({key:d.key,number:'QA-VOUCHER',original:d.created,by:snap.name,status:'Pendiente de pago',data:{lines,total:lines.reduce((a,i)=>a+i.total,0),net:lines.reduce((a,i)=>a+i.net,0)}});
     snap.products[0].available-=d.items.reduce((a,i)=>a+i.qty,0);
    }
    if(op==='mobile_apply'){
     const t=snap.tickets.find(t=>t.key===d.data.ticket);
     if(d.kind==='pay'){t.status='Pagado';t.data.method='Efectivo';snap.products[0].stock-=t.data.lines.reduce((a,i)=>a+i.qty,0)}
     if(d.kind==='deliver')t.data.delivery={by:snap.name,date:d.created};
     if(d.kind==='deliver_partial'){t.data.delivery_lines??={};for(const i of d.data.lines)t.data.delivery_lines[i.id]=(t.data.delivery_lines[i.id]||0)+i.qty;if(t.data.lines.every(i=>(t.data.delivery_lines[i.id]||0)>=i.qty))t.data.delivery={by:snap.name,date:d.created};}
    }
    put('snapshot',snap);answer={number:'QA-'+d.key,status:'OK'}
   }
   setTimeout(()=>context.rpcReply(Number(id),JSON.stringify({result:answer}),''),1);
  },
  version:()=>calls.push(['version']),online:()=>calls.push(['online']),checkUpdate:id=>calls.push(['checkUpdate',id]),download:()=>calls.push(['download'])
 };
 vm.runInContext(src,context);
}
const js=s=>vm.runInContext(s,context);
async function wait(s){for(let i=0;i<100;i++){if(js(s))return;await new Promise(r=>setTimeout(r,10))}throw Error('timeout: '+s)}
(async()=>{
 load();await wait("!busy&&msg==='Conectado'&&unlocked");
 assert.equal(js('VERSION'),'0.6.12');
 js('panel()');assert(js("$('content').innerHTML.includes('Buscar actualizaciones')"));
 js('updateMenu()');assert(js("page==='updates'&&$('otaCheck').disabled&&$('otaInstall').hidden"));
 js("window.manualUpdateReply(String(updateRequest),'0.6.13',true,'')");
 assert(js("$('otaAvailable').textContent==='0.6.13'&&!$('otaInstall').hidden&&!$('otaCheck').disabled"));
 js("$('otaInstall').onclick()");assert(js("calls.some(c=>c[0]==='download')"));
 js("checkUpdates();window.manualUpdateReply(String(updateRequest),'0.6.12',false,'')");
 assert(js("$('otaInstall').hidden&&$('otaStatus').textContent.includes('No hay')"));
 js("checkUpdates();window.manualUpdateReply(String(updateRequest),'',false,'Error de red')");
 assert(js("$('otaInstall').hidden&&!$('otaCheck').disabled&&$('otaStatus').textContent==='Error de red'"));
 put('mode','offline');js('window.otaBaseline=calls.length;checkUpdates()');
 assert(js("calls.length===otaBaseline&&$('otaInstall').hidden&&$('otaStatus').textContent.includes('Sin conexión')"));
 put('mode','public');js("$('panel').close()");
 console.log('PASS: OTA manual menu, newer/current version, install, network error and offline');
 await js("$('offlineToggle').onclick()");assert.equal(js("$('state').textContent"),'Offline manual');assert.equal(js("$('connection').value"),'offline');assert(js("$('refresh').disabled"));
 await js("shop();$('q').value='F001';list();add(1,1);window.accept=false;issue()");assert(js("pending().length===0&&Object.keys(cart).length===1"));js("window.accept=true;cart={};");
 await js("window.baseline=calls.length;listeners.online();timers.forEach(f=>f());shop();$('q').value='F001';list();add(1,1);(async()=>{await issue();payForm();await payCommit();await confirmDelivery()})()");
 assert(js("pending().length===3&&project()[0].stock===6&&calls.length===baseline"));
 assert(js("ticketByKey(currentTicket).status==='Pago por sincronizar'&&ticketByKey(currentTicket).delivery.local"));
 const keys=JSON.stringify(js("pending().map(x=>x.d.key)"));
 console.log("PASS: manual offline, no RPC on online event or timer, voucher + pay + delivery, stock 7 to 6");
 load();assert(js("unlocked&&calls.length===0&&pending().length===3&&Caja.mode()==='offline'"));assert.equal(JSON.stringify(js("pending().map(x=>x.d.key)")),keys);
 await js("$('refresh').onclick()");assert(js("unlocked&&calls.length===0"));
 await js("$('offlineToggle').onclick()");await wait("!busy&&pending().length===0&&msg==='Conectado'");
 assert(js("Caja.mode()==='public'&&project()[0].stock===6&&calls.filter(c=>c[0]==='mobile_sale').length===1&&calls.filter(c=>c[0]==='mobile_apply').length===2"));
 console.log("PASS: restart persisted mode and UUIDs; resume sent exactly 3 events and reconciled stock (simulated server)");
 await js("changeConnection('local')");await wait("!busy&&msg==='Conectado'");
 await js("changeConnection('offline')");assert(js("Caja.mode()==='offline'&&Caja.previousMode()==='local'"));
 await js("$('offlineToggle').onclick()");await wait("!busy&&msg==='Conectado'");assert(js("Caja.mode()==='local'"));
 console.log("PASS: restores previous LAN profile");
 await js("changeConnection('offline')");await js("shop();add(1,2);(async()=>{await issue();payForm();await payCommit();queue('deliver_partial',{ticket:currentTicket,lines:[{id:1,qty:1}]})})()");
 assert(js("pending().length===3&&ticketByKey(currentTicket).deliveryLines[1]===1&&!ticketByKey(currentTicket).delivery&&project()[0].stock===4"));
 const partialKey=js("currentTicket");
 load();await js("$('refresh').onclick()");assert(js("pending().length===3&&ticketByKey('"+partialKey+"').deliveryLines[1]===1"));
 js("queue('deliver_partial',{ticket:'"+partialKey+"',lines:[{id:1,qty:1}]})");assert(js("pending().length===4&&ticketByKey('"+partialKey+"').delivery.local&&project()[0].stock===4"));
 await js("$('offlineToggle').onclick()");await wait("!busy&&pending().length===0&&msg==='Conectado'");
 assert(js("project()[0].stock===4&&ticketByKey('"+partialKey+"').delivery&&calls.filter(c=>c[0]==='mobile_apply'&&c[1].kind==='deliver_partial').length===2"));
 console.log("PASS: partial deliveries survive restart, synchronize both UUIDs and do not move stock a second time");
 put('network',false);load();assert(js("unlocked&&calls.length===0&&$('state').textContent==='Offline · sin red'"));
 js('shop()');await wait("unlocked&&page==='shop'");assert(js("calls.length===0"));
 await js("add(1,1);(async()=>{await issue();payForm();await payCommit();await confirmDelivery()})()");
 assert(js("pending().length===3&&project()[0].stock===3&&calls.length===0"));
 load();assert(js("pending().length===3&&calls.length===0"));js('shop()');await wait("unlocked&&page==='shop'");
 put('network',true);js("listeners.online()");await wait("!busy&&pending().length===0&&msg==='Conectado'");
 assert(js("project()[0].stock===3&&calls.filter(c=>c[0]==='mobile_sale').length===1&&calls.filter(c=>c[0]==='mobile_apply').length===2"));
 console.log("PASS: automatic offline without WiFi/mobile data, sale after restart without PIN, no RPC until network returns");
 // Transfer confirmation requires a reference and does not move stock before confirmation.
 put('network',false);let bankdb=get('db',{});bankdb.methods.push({id:2,name:'Banco',bank:true,cash:false});put('db',bankdb);load();
 await js("shop();add(1,1);issue()");assert(js("project()[0].stock===3&&pending().length===1&&ticketByKey(currentTicket).status==='Pendiente de pago'"));
 await js("payForm();$('m1').value=0;$('m2').value=7990;$('payChannel067').value='transfer';$('payRef067').value='';payCommit()");
 assert(js("project()[0].stock===3&&pending().length===1"));
 await js("$('payRef067').value='QA-OFFLINE-067';window.accept=false;payCommit()");
 assert(js("project()[0].stock===3&&pending().length===1"));
 await js("window.accept=true;payCommit()");
 assert(js("project()[0].stock===2&&pending().length===2&&ticketByKey(currentTicket).verification.reference==='QA-OFFLINE-067'&&$('content').innerHTML.includes('QA-OFFLINE-067')"));
 load();assert(js("project()[0].stock===2&&pending().length===2&&calls.length===0"));
 put('network',true);js("listeners.online()");await wait("!busy&&pending().length===0&&msg==='Conectado'");
 assert(js("project()[0].stock===2&&calls.filter(c=>c[0]==='mobile_apply'&&c[1].kind==='pay'&&c[1].data.verification.reference==='QA-OFFLINE-067').length===1"));
 console.log("PASS: transfer offline, mandatory reference and manual confirmation, voucher, persisted queue and one stock decrement");
 put("network",false);let expired=get("db",{});expired.lastEpoch=Date.now()-8*86400000;put("db",expired);load();assert(js("!unlocked&&!access()&&calls.length===0"));console.log("PASS: expired authorization rejected without network");
 process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
