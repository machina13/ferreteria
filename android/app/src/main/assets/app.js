const $=id=>document.getElementById(id),icons={
cart:'M1 3h3l3 13h13l3-10H5m4 1 1 8m5-8-1 8M6 11h15M10 20a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0M20 20a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0',
barcode:'M2 4h20v16H2zM6 5v14m4-14v14m3-14v14m5-14v14',
tag:'M3 3h9l10 10-9 9L3 12zM9 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
box:'M2 7l10-5 10 5v11l-10 5-10-5zM2 7l10 5 10-5m-10 5v11M7 4.5l10 5V14',
receipt:'M4 2h16v20l-4-2-4 2-4-2-4 2zM8 7h8m-8 4h8m-8 4h5',
sales:'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l4 2',
help:'M6 8a6 6 0 1 1 9 5q-3 1-3 4m0 4v.2',
home:'M3 10l9-8 9 8v12H3z',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',menu:'M2 5h20M2 12h20M2 19h20'}
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(e.dataset.icon==='help'?3.6:1.9)+'"><path d="'+icons[e.dataset.icon]+'"/></svg>')
const VERSION='0.6.11',MAX_DAYS=7
const manualOffline=()=>Caja.mode()==='offline'
const networkAvailable=()=>{try{return typeof Caja.hasNetwork!=='function'||Caja.hasNetwork()}catch{return true}}
let db=JSON.parse(Caja.read()),busy=false,reader=null,cart={},msg='Conectando…',unlocked=false,rpcSeq=0,waiters=new Map(),page='',fileContext='',batchDraft=null,printer={}
db.rows??=[];db.ops??=[];db.products??=[];db.tickets??=[];db.methods??=[];db.archives??={}
try{printer=JSON.parse(localStorage.getItem('printer')||'{}')}catch(e){}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const money=n=>'$'+Math.round(Number(n)||0).toLocaleString('es-CL')
const uid=()=>db.uid,uuid=()=>crypto.randomUUID(),stamp=()=>new Date().toISOString()
const all=()=>[...db.rows,...db.ops],pending=()=>all().filter(r=>!r.ref),live=r=>!r.ref||r.dirty
const byDate=(a,b)=>String(a.d.created).localeCompare(String(b.d.created))
const format=s=>s?new Date(s.includes('T')?s:s.replace(' ','T')+'Z').toLocaleString('es-CL'):'—'
const nval=x=>Number(String(x).replace(',','.')),clp=x=>Math.round(x)
function save(){Caja.save(JSON.stringify(db))}
function persist(r,arr){arr.push(r);try{save();return true}catch(e){arr.pop();AurisUI.notice('No se guardó. Revise el almacenamiento.');return false}}
function authorizedLocal(){return !!(db.uid&&!db.loggedOut&&db.lastEpoch&&Date.now()-db.lastEpoch<=MAX_DAYS*86400000&&db.lastEpoch<=Date.now())}
unlocked=authorizedLocal()
function access(role='user',resume=null){
 if(!db.uid||db.loggedOut){if(networkAvailable()&&!manualOffline())Caja.online();else AurisUI.notice('Primera activación: conecta la caja a Odoo y sincroniza el catálogo una vez.');return false}
 unlocked=authorizedLocal()
 if(!unlocked){draw();AurisUI.notice('La autorización local de 7 días venció. Conecta y sincroniza con Odoo para renovarla.');if(networkAvailable()&&!manualOffline())Caja.online();return false}
 if(role==='admin'&&!db.admin||role==='cash'&&!db.cash){AurisUI.notice('Función restringida por Odoo');return false}
 return true
}
function project(){
 let map=new Map(db.products.map(p=>[p.id,{...p}]))
 for(let r of all().filter(live).sort(byDate)){
  if(!r.d.kind){
   for(let i of r.d.items){let p=map.get(i.id)||[...map.values()].find(p=>p.sku===i.sku);if(p){p.available-=i.qty;if(r.d.paid)p.stock-=i.qty}}
  }else{
   let a=r.d.data
   if(r.d.kind==='batch'&&a.mode==='productos')for(let p of r.preview||[])map.set(p.id,{...p})
   if(r.d.kind==='edit_product'&&map.has(a.id)){let p=map.get(a.id),gross=p.price?clp(a.price*p.gross/p.price):a.price,net=p.price?clp(a.price*p.net/p.price):a.price;Object.assign(p,{name:a.name,sku:a.sku,bar:a.bar,price:a.price,gross,net,tax:gross-net,cost:a.cost,brand:a.brand,family:a.family,supplier:a.supplier,active:a.active})}
   if(r.d.kind==='edit_product_full'&&map.has(a.id)){let p=map.get(a.id),net=clp(a.tax_included?a.price/1.19:a.price),gross=clp(a.tax_included?a.price:a.price*1.19);if(a.count!==a.before){p.available+=a.count-p.stock;p.stock=a.count}Object.assign(p,{name:a.name,sku:a.sku,bar:a.bar,price:a.price,gross,net,tax:gross-net,cost:a.cost,brand:a.brand,family:a.family,supplier:a.supplier,supplier_id:a.supplier_id,unit:a.unit,unit_id:a.unit_id,description:a.description,location_note:a.location_note,minimum:a.minimum,active:a.active,purchase_tax:clp(a.cost*.19),purchase_gross:clp(a.cost*1.19),has_photo:a.remove_photo?false:!!a.photo||p.has_photo})}
   if(r.d.kind==='minimum'&&map.has(a.id))map.get(a.id).minimum=a.minimum
   if(r.d.kind==='adjust'&&map.has(a.id)){let p=map.get(a.id);p.available+=a.count-p.stock;p.stock=a.count}
   if(['receipt','receipt_new'].includes(r.d.kind))for(let x of r.preview||[]){let p=map.get(x.product)||[...map.values()].find(p=>p.sku===x.sku);if(p){p.stock+=x.qty;p.available+=x.qty}}
   if(r.d.kind==='pay'||r.d.kind==='cancel'){
    let t=ticketByKey(a.ticket,false)
    if(t)for(let i of t.items){let p=map.get(i.id)||[...map.values()].find(p=>p.sku===i.sku);if(p){if(r.d.kind==='pay'){if(!r.error)p.stock-=i.qty}else p.available+=i.qty}}
   }
  }
 }
 return [...map.values()].map(p=>({...p,reorder_qty:p.minimum!=null&&p.stock<=p.minimum&&p.target!=null?Math.max(0,p.target-p.stock):0}))
}
const products=()=>project().filter(p=>p.active!==false)
function ticketList(includeOps=true){
 let m=new Map((db.tickets||[]).map(t=>[t.key,{key:t.key,ref:t.number,date:t.original||t.date,by:t.by,status:t.status,items:t.data?.lines||[],total:t.data?.total||0,net:t.data?.net||0,method:t.data?.method,verification:t.data?.payment_verification,delivery:t.data?.delivery,deliveryLines:t.data?.delivery_lines||{},paymentDate:t.payment_date||t.data?.payment_original,remote:true,expiry:t.expiry}]))
 for(let r of db.rows){if(m.has(r.d.key)&&!live(r))continue;let items=r.d.items.map(i=>({...i,total:i.line_total??clp(i.gross*i.qty),net:i.line_net??clp((i.net??i.gross)*i.qty)}));m.set(r.d.key,{key:r.d.key,ref:r.ref,date:r.d.created,by:db.name,status:r.d.paid?'Pagado local':'Pendiente de pago',paymentDate:r.d.paid?r.d.created:null,items,total:r.sum,net:items.reduce((a,i)=>a+i.net,0),error:r.error,local:!r.ref,method:r.d.paid?'Efectivo':null})}
 if(includeOps)for(let r of db.ops.filter(live)){let t=m.get(r.d.data.ticket);if(t&&r.d.kind==='pay'){t.status=r.error?'Pago pendiente de revisión':'Pago por sincronizar';t.paymentDate=r.d.created;t.error=r.error;t.verification=r.d.data.verification;t.method=r.d.data.parts.map(p=>{let m=db.methods.find(m=>m.id===p.method);return m?.bank&&t.verification?.channel==='transfer'?'Transferencia bancaria':m?.name||'Pago'}).join(' + ')}if(t&&r.d.kind==='deliver')t.delivery={by:db.name,date:r.d.created,local:true};if(t&&r.d.kind==='deliver_partial'){t.deliveryLines={...(t.deliveryLines||{})};for(let i of r.d.data.lines)t.deliveryLines[i.id]=(t.deliveryLines[i.id]||0)+i.qty;if(t.items.every(i=>(t.deliveryLines[i.id]||0)>=i.qty))t.delivery={by:db.name,date:r.d.created,local:true};if(r.error)t.error=r.error;}if(t&&r.d.kind==='cancel'){t.status='Anulación por sincronizar';t.error=r.error}}
 return [...m.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)))
}
const ticketByKey=(key,ops=true)=>ticketList(ops).find(t=>t.key===key||t.ref===key)
function draw(){
 unlocked=authorizedLocal()
 const ps=db.loggedOut||!unlocked?[]:products()
 const manual=manualOffline()
 $('connection').disabled=busy;$('connection').value=Caja.mode()
 $('offlineToggle').disabled=busy;$('offlineToggle').setAttribute('aria-pressed',String(manual));$('offlineToggle').textContent=manual?'Volver a conexión y sincronizar':'Activar modo offline'
 if(manual)$('update').hidden=true
 $('hello').textContent=db.name&&!db.loggedOut?'Hola, '+db.name:'Activa tu caja'
 $('who').textContent=db.uid&&!db.loggedOut?(db.admin?'Administrador':db.cash?'Vendedor–Cajero':'Acceso restringido')+' · '+(unlocked?'Autorizado':'Bloqueado'):'Entra en Odoo'
 $('state').textContent=manual?'Offline manual':!networkAvailable()?'Offline · sin red':msg;$('when').textContent='Última sincronización · '+(db.last||'Sin descargar')
 $('count').textContent=ps.length;$('empty').textContent=pending().length;$('orders').textContent=ps.filter(p=>p.minimum!==null&&p.minimum!==undefined&&p.stock<=p.minimum).length
 let ts=(db.loggedOut||!unlocked?[]:ticketList()).filter(t=>['Pagado','Pagado local','Pago por sincronizar'].includes(t.status));$('total').textContent=money(ts.reduce((s,t)=>s+t.total,0))
 $('refresh').textContent=!networkAvailable()&&!manual?'Sin red · ventas locales':manual?'Sincronización pausada':busy?'Sincronizando…':'Sincronizar'
 $('refresh').disabled=busy||manual||!networkAvailable();$('logout').disabled=busy
}
window.rpcReply=(id,content,error)=>{let w=waiters.get(id);if(!w)return;waiters.delete(id);clearTimeout(w.timer);if(error)w.reject(Error(error));else{try{w.resolve(JSON.parse(content))}catch(e){w.reject(e)}}}
function api(op,d={}){
 if(manualOffline())return Promise.reject(Error('Offline manual'))
 const payload={jsonrpc:'2.0',method:'call',id:1,params:{model:'auris.ticket',method:'operate',args:[op,d],kwargs:{}}}
 return new Promise((resolve,reject)=>{let id=++rpcSeq;let timer=setTimeout(()=>{waiters.delete(id);reject(Error('Sin conexión con Odoo'))},60000);waiters.set(id,{timer,reject,resolve:j=>{if(j.error){if(j.error.code===100||j.error.data?.name?.includes('SessionExpired'))reject(Error('Sesión vencida'));else resolve({error:j.error.data?.message||'Revisar operación'})}else resolve(j.result)}});Caja.rpc(String(id),JSON.stringify(payload))})
}
async function sync(){
 if(manualOffline()||!networkAvailable()){msg=manualOffline()?'Offline manual':'Offline · sin red';draw();return false}
 if(busy)return false
 busy=true;draw()
 try{
  let c=await api('mobile_snapshot')
  if(!c?.uid)throw Error('Inicie sesión')
  if(db.uid&&c.uid!==db.uid){
   if(pending().length||!db.loggedOut){msg='Use la cuenta original o cierre la caja';return false}
   let archives={...db.archives,[db.uid]:{rows:db.rows,ops:db.ops}}
   let prior=archives[c.uid]||{rows:[],ops:[]}
   db={...prior,archives,products:[],tickets:[],methods:[]};cart={};unlocked=false
  }
  if(!db.uid||db.loggedOut){Object.assign(db,c,{lastEpoch:Date.now(),last:new Date().toLocaleString('es-CL'),loggedOut:false});save()}
  unlocked=true
  for(let r of pending().sort(byDate)){
   let a=await api(r.d.kind?'mobile_apply':'mobile_sale',r.d)
   if(a?.error)r.error=a.error
   else if(a?.number){r.ref=a.number;r.status=a.status;r.result=a.result;r.dirty=true;delete r.error}
   else throw Error('Respuesta no confirmada')
   save()
  }
  if(all().some(r=>r.dirty)){c=await api('mobile_snapshot');if(!c?.uid||c.uid!==db.uid)throw Error('Sesión cambió')}
  all().forEach(r=>delete r.dirty)
  Object.assign(db,c,{lastEpoch:Date.now(),last:new Date().toLocaleString('es-CL'),loggedOut:false})
  save();msg=pending().length?'Revisar '+pending().length+' pendientes':'Conectado'
  Caja.version();if(page==='receipt'&&window.currentTicket&&ticketByKey(window.currentTicket))receipt(window.currentTicket);return true
 }catch(e){msg=e.message==='Sesión vencida'||!db.uid?'Inicia sesión en Odoo':'Modo offline';return false}
 finally{busy=false;draw()}
}
function stop(){reader?.reset();reader=null}
$('panel').onclose=()=>{stop();page=''}
$('close').onclick=()=>$('panel').close()
function show(title,html,id=''){stop();page=id;$('title').textContent=title;$('content').innerHTML=html;$('panel').openPage()}
const btn=(label,fn,style='')=>'<button class="act '+style+'" onclick="'+fn+'">'+label+'</button>'
const field=(name,label,value='',type='text',extra='')=>'<label class="field">'+label+'<input id="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>'
const sel=(id,name,values,val='')=>'<label class="field">'+name+'<select id="'+id+'">'+values.map(v=>{let k=typeof v==='object'?v.id:v,l=typeof v==='object'?v.name:v;return '<option value="'+esc(k)+'" '+(String(k)===String(val)?'selected':'')+'>'+esc(l)+'</option>'}).join('')+'</select></label>'
const val=id=>$(id).value,num=id=>nval(val(id)),empty='NO HAY REGISTROS DISPONIBLES'
function queue(kind,data,preview=[]){
 if(!access(['pay','cancel','deliver','deliver_partial'].includes(kind)?'cash':'admin'))return false
 const d={uid:uid(),key:uuid(),created:stamp(),kind,data}
 if(!persist({d,preview},db.ops))return false
 draw();sync();return true
}
function findProducts(q,ps=products()){
 q=q.trim().toLowerCase();if(!q)return []
 return ps.filter(p=>[p.sku,p.bar,p.name,p.brand,p.supplier].join(' ').toLowerCase().includes(q)).sort((a,b)=>(String(b.sku).toLowerCase()===q)-(String(a.sku).toLowerCase()===q)).slice(0,60)
}
function catalog(mode='buscar',all=false){
 if(!access())return
 show(mode==='stock'?'Consultar stock':mode==='precio'?'Consultar precio':'Productos','<input id="q" placeholder="Buscar por SKU, código o descripción"><div id="results"></div>'+ (db.admin?btn('Nuevo producto','productForm()')+btn('Carga masiva','batchForm(\'productos\')'):''),'catalog')
 function render(){let q=val('q'),ps=all&&!q?project():findProducts(q);$('results').innerHTML=ps.map(p=>'<button class="row cardline" style="width:100%;text-align:left" onclick="detail('+p.id+')"><span>'+esc(p.name)+'<small>'+esc(p.sku)+' · Stock '+p.stock+'</small></span><b>'+money(p.gross)+'</b></button>').join('')||(q?'NO SE ENCONTRARON PRODUCTOS':'Escribe un SKU o descripción.')}
 $('q').oninput=render;render()
}
function detail(id){
 let p=project().find(x=>x.id===id);if(!p)return
 show('Ficha de producto','<h3>'+esc(p.name)+'</h3>'+[['SKU',p.sku],['Código de barras',p.bar],['Familia',p.family],['Marca',p.brand],['Proveedor',p.supplier],['Unidades físicas',p.stock],['Disponible estimado',p.available],['Mínimo (20%)',p.minimum??'Sin configurar'],['Objetivo (100%)',p.target??'Sin configurar'],['Cantidad por reponer',p.reorder_qty??0],['Costo neto',db.admin?money(p.cost):'Restringido'],['Neto',money(p.net)],['IVA',money(p.tax)],['Precio final',money(p.gross)],['Fecha registro',format(p.created)],['Estado',p.active?'Activo':'Inactivo'],['Último movimiento',p.last]].map(([k,v])=>'<p>'+esc(k)+' <b>'+esc(v)+'</b></p>').join('')+(db.admin?btn('Ajustar inventario','adjust('+id+')')+(id>0?btn('Editar ficha','productForm('+id+')'):''):'')+btn('Volver a productos','catalog()'))
}
function shop(){
 if(!access('user',shop))return
 show('Nueva venta','<input id="q" placeholder="Producto, SKU o código">'+btn('Activar cámara','scan()')+btn('Pausar cámara','pauseCamera()')+'<div id="video"></div><div id="basket"></div><div id="list"></div>','shop')
 $('q').oninput=list;$('q').onkeydown=e=>{if(e.key==='Enter')code(val('q'))};list()
}
function code(s){pauseCamera();$('q').value=s;let p=products().find(p=>s&&(p.bar===s||p.sku===s));if(p){$('q').value='';add(p.id,1)}else list()}
function pauseCamera(){stop();if($('video'))$('video').innerHTML=''}
function scan(){pauseCamera();$('video').innerHTML='<video id="cam" muted playsinline></video>';reader=new ZXing.BrowserMultiFormatReader();reader.decodeFromVideoDevice(null,$('cam'),r=>{if(r&&reader)code(r.getText())}).catch(()=>{if($('video'))$('video').textContent='Revise permiso de cámara o ingrese el código.'})}
function add(id,n){
 let p=products().find(p=>p.id===id);if(!p)return
 if(pending().some(r=>r.d.kind==='edit_product_full'&&r.d.data.id===id))return AurisUI.notice('Este SKU tiene una edición pendiente; sincronice antes de venderlo.');
 let q=(cart[id]?.qty||0)+n;if(n>0&&q>p.available)return AurisUI.notice('Stock local insuficiente')
 if(q<=0)delete cart[id];else{if(!p.sale_tax_configured&&p.sale_tax_configured!==undefined)return AurisUI.notice('Actualice el catálogo: IVA 19% obligatorio');let i={id,sku:p.sku,qty:q,name:p.name,price:p.price,gross:p.gross,net:p.net??p.gross,tax_included:p.tax_included};if(p.sale_tax_configured){i.line_net=clp(q*p.price/(p.tax_included?1.19:1));i.line_total=clp(q*p.price*(p.tax_included?1:1.19))}cart[id]=i}
 list()
}
const total=items=>items.reduce((s,i)=>s+(i.line_total??clp(i.qty*i.gross)),0),net=items=>items.reduce((s,i)=>s+(i.line_net??clp(i.qty*i.net)),0)
function list(){
 let q=val('q'),items=Object.values(cart)
 $('basket').innerHTML=items.map(i=>'<div class="row cardline"><button onclick="add('+i.id+',-1)">−</button>'+i.qty+' × '+esc(i.name)+'<b>'+money(i.line_total??i.gross*i.qty)+'</b></div>').join('')+(items.length?'<p>Neto '+money(net(items))+' · IVA '+money(total(items)-net(items))+'</p>'+btn('Generar voucher · '+money(total(items)),'issue()', 'orange'):'')
 let recent=[...new Set(ticketList().filter(t=>t.status.includes('Pagado')||t.status.includes('Pago por')).flatMap(t=>t.items.map(i=>i.id)))].slice(0,3).map(id=>products().find(p=>p.id===id)).filter(Boolean)
 let ps=q?findProducts(q):recent.length?recent:products().slice(0,5)
 $('list').innerHTML=(!q?'<h3>Productos disponibles / recientes</h3>':'')+(ps.map(p=>'<button class="row cardline" style="width:100%;text-align:left" onclick="add('+p.id+',1)"><span>'+esc(p.name)+'<small>'+esc(p.sku)+' · '+esc(p.bar)+' · Stock '+p.available+'</small></span><b>'+money(p.gross)+' ＋</b></button>').join('')||(q?'NO SE ENCONTRARON PRODUCTOS':'AÚN NO EXISTEN PRODUCTOS VENDIDOS'))
}
async function issue(){
 if(!access())return
 let items=Object.values(cart),sum=total(items);if(!items.length)return
 if(items.some(i=>!products().some(p=>p.id===i.id&&p.available>=i.qty&&p.price===i.price&&p.gross===i.gross&&p.tax_included===i.tax_included)))return AurisUI.notice('Cambió el catálogo. Retire y vuelva a agregar el producto.')
 if(!await AurisUI.confirm('¿Generar voucher pendiente por '+money(sum)+'?'))return
 let d={key:uuid(),uid:uid(),paid:false,items,created:stamp()}
 if(!persist({d,sum},db.rows))return
 cart={};draw();receipt(d.key);sync()
}
function receipt(key){
 if(!access())return
 let t=ticketByKey(key);if(!t)return AurisUI.notice('Voucher no encontrado')
 show('Comprobante','<div id="slip"><h3>AURIS SPA · Ferretería Buin</h3><h4>'+esc(t.status.toUpperCase())+'</h4><p>'+esc(t.ref||'VOUCHER LOCAL')+'</p><small>'+esc(t.key)+'</small><p>'+esc(format(t.date))+' · '+esc(t.by)+'</p>'+t.items.map(i=>'<p>'+esc(i.sku)+' · '+esc(i.name)+'<br>'+i.qty+' × '+money(i.gross??(i.total/i.qty))+' = '+money(i.total??i.line_total??i.gross*i.qty)+'</p>').join('')+'<p>Neto '+money(t.net)+' · IVA '+money(t.total-t.net)+'</p><h2>'+money(t.total)+'</h2><p>'+esc(t.method||'')+'</p>'+(t.verification?.reference?'<p>Referencia bancaria: '+esc(t.verification.reference)+'</p>':'')+(t.verification?.by?'<p>Confirmado por: '+esc(t.verification.by)+' · '+esc(t.verification.date||'')+'</p>':'')+'<p>'+esc(t.delivery?'Entrega '+(t.delivery.local?'por sincronizar':'confirmada')+' · '+t.delivery.by:'Entrega pendiente')+'</p><div id="qr"></div><p>Documento interno, sin validez tributaria.</p></div>'+
 btn('Imprimir / PDF','Caja.print()', 'print')+btn('Compartir','shareReceipt()','print')+btn('Impresora térmica','thermalReceipt()','print')+(db.cash&&t.status==='Pendiente de pago'?btn('Confirmar pago','payForm()', 'orange')+btn('Anular voucher','cancelTicket()'):'')+(db.cash&&['Pagado','Pagado local','Pago por sincronizar'].includes(t.status)&&!t.delivery?btn('Confirmar entrega','confirmDelivery()'):'')+btn('Configuración impresoras','printerForm()'),'receipt')
 window.currentTicket=t.key
 try{let w=new ZXing.BrowserQRCodeSvgWriter();$('qr').appendChild(w.write(t.key,145,145))}catch(e){}
}
function receiptText(t){return 'AURIS SPA - Ferreteria Buin\n'+t.status+'\n'+(t.ref||'LOCAL')+'\n'+t.key+'\n'+format(t.date)+' - '+t.by+'\n'+t.items.map(i=>i.qty+' x '+i.sku+' '+i.name+' '+money(i.total??i.line_total??i.gross*i.qty)).join('\n')+'\nNeto '+money(t.net)+' IVA '+money(t.total-t.net)+'\nTOTAL '+money(t.total)+'\n'+(t.method||'')+(t.verification?.reference?'\nReferencia bancaria: '+t.verification.reference:'')+'\nDocumento interno, sin validez tributaria.'}
function shareReceipt(){let t=ticketByKey(window.currentTicket);if(t)Caja.share(receiptText(t))}
function payForm(){
 if(!access('cash'))return
 let t=ticketByKey(window.currentTicket)||window.externalTicket;if(!t||t.status!=='Pendiente de pago')return
 let methods=db.methods;if(!methods.length)return AurisUI.notice('No hay medios de pago sincronizados')
 show('Confirmar pago y cerrar venta','<h3>'+money(t.total)+'</h3><p>El stock físico no cambia hasta confirmar que recibiste el pago. Verifica el abono en tu banco; AURIS no consulta la cuenta bancaria.</p>'+methods.map(m=>field('m'+m.id,esc(m.bank?m.name+' / transferencia bancaria':m.name),0,'number','min="0" step="1"')).join('')+(methods.some(m=>m.bank)?sel('payChannel067','Tipo de pago bancario',[{id:'',name:'Seleccionar si usa Banco'},{id:'card',name:'Tarjeta'},{id:'transfer',name:'Transferencia bancaria'}],'')+field('payRef067','Referencia de transferencia (obligatoria)'):'')+btn('Confirmar pago recibido y cerrar venta','payCommit()', 'orange'),'pay')
 let cash=methods.find(m=>m.cash);if(cash)$('m'+cash.id).value=t.total
}
let paying067=false
async function payCommit(){
 if(paying067||!access('cash'))return
 let t=ticketByKey(window.currentTicket)||window.externalTicket,parts=db.methods.map(m=>({method:m.id,amount:num('m'+m.id)})).filter(p=>p.amount>0)
 if(!t||t.status!=='Pendiente de pago'||parts.some(p=>!Number.isInteger(p.amount))||parts.reduce((s,p)=>s+p.amount,0)!==t.total)return AurisUI.notice('El pago debe cuadrar con el total y estar pendiente')
 let bank=parts.some(p=>db.methods.find(m=>m.id===p.method)?.bank),channel=bank?val('payChannel067'):'cash',reference=bank&&channel==='transfer'?val('payRef067').trim().toUpperCase():''
 if(bank&&!['card','transfer'].includes(channel)||channel==='transfer'&&(reference.length<3||reference.length>120))return AurisUI.notice('Selecciona el tipo de pago y registra la referencia de transferencia.')
 paying067=true
 try{if(!await AurisUI.confirm('¿Verificaste que recibiste '+money(t.total)+'? Al confirmar se cierra la venta y se descuenta el stock.'))return
 if(queue('pay',{ticket:t.key,parts,verification:{confirmed:true,channel,reference}})){window.externalTicket=null;if(ticketByKey(t.key))receipt(t.key);else pendingList()}}
 finally{paying067=false}
}
async function confirmDelivery(){let t=ticketByKey(window.currentTicket);if(t&&await AurisUI.confirm('¿Confirmar entrega física de mercadería?')&&queue('deliver',{ticket:t.key}))receipt(t.key)}
async function cancelTicket(){let t=ticketByKey(window.currentTicket);if(t&&await AurisUI.confirm('¿Anular el voucher pendiente?')&&queue('cancel',{ticket:t.key}))receipt(t.key)}
function historyList(filter='all'){
 if(!access())return
 show('Ventas y vouchers','<input id="hq" placeholder="Número, UUID, vendedor o producto"><div id="hlist"></div>','history')
 function render(){let q=val('hq').trim().toLowerCase();$('hlist').innerHTML=ticketList().filter(t=>(filter==='all'||t.status==='Pendiente de pago')&&(!q||[t.key,t.ref,t.by,...t.items.map(i=>i.name)].join(' ').toLowerCase().includes(q))).map(t=>btn(esc(t.ref||'Voucher local')+' · '+money(t.total)+'<small>'+esc(format(t.date))+' · '+esc(t.status)+(t.error?' · '+esc(t.error):'')+'</small>',"receipt('"+t.key+"')",t.local?'orange':'')).join('')||empty}
 $('hq').oninput=render;render()
}
function pendingList(){
 if(!access())return
 show('Operaciones pendientes',pending().sort(byDate).map(r=>'<div class="cardline"><b>'+esc(r.d.kind||'Voucher')+'</b><p>'+esc(format(r.d.created))+' · '+esc(r.d.key)+'</p><p class="error">'+esc(r.error||'Esperando sincronización')+'</p>'+(!r.d.kind?btn('Ver comprobante',"receipt('"+r.d.key+"')"):'')+'</div>').join('')||empty)
 $('content').innerHTML+=btn('Reintentar sincronización','retry()','orange')+btn('Exportar pendientes JSON','exportPending()')+btn('Revisar en Odoo','Caja.online()')+(db.admin?btn('Conciliar venta con precio original','reviewForm()'):'')
}
async function retry(){if(manualOffline()){AurisUI.notice('La sincronización está pausada. Vuelve a conexión desde Inicio.');return}await sync();pendingList()}
const b64=s=>{let bytes=new TextEncoder().encode(s),bin='';for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(bin)}
function exportPending(){Caja.export('Auris-pendientes.json','application/json',b64(JSON.stringify(pending(),null,2)))}
function inventory(filter='all'){
 if(!access())return
 let ps=project(),low=ps.filter(p=>p.minimum!=null&&p.stock<=p.minimum),neg=ps.filter(p=>p.stock<0),active=ps.filter(p=>p.active)
 let group={}
 for(let p of ps){let k=(p.supplier||'SIN PROVEEDOR')+' / '+(p.brand||'SIN MARCA');(group[k]??=[]).push(p)}
 let shown=filter==='low'?low:filter==='negative'?neg:filter==='active'?active:ps
 show('Inventario','<div class="choices">'+btn('Unidades físicas '+ps.reduce((s,p)=>s+p.stock,0),"inventory('all')")+btn('Stock bajo '+low.length,"inventory('low')")+btn('Activos '+active.length,"inventory('active')")+btn('Stock negativo '+neg.length,"inventory('negative')")+'</div><p>'+ps.length+' SKU · '+new Set(ps.map(p=>p.supplier)).size+' grupos de proveedor · '+new Set(ps.map(p=>p.brand)).size+' grupos de marca</p><input id="iq" placeholder="Filtrar SKU, familia, proveedor o marca"><div id="iv"></div>')
 function render(){let q=val('iq').toLowerCase();$('iv').innerHTML=Object.entries(group).map(([k,arr])=>{let rows=arr.filter(p=>shown.includes(p)&&[p.sku,p.name,p.family,k].join(' ').toLowerCase().includes(q));return rows.length?'<details open><summary>'+esc(k)+' · '+rows.reduce((s,p)=>s+p.stock,0)+' unidades</summary>'+rows.map(p=>btn(esc(p.sku)+' · '+esc(p.name)+'<small>'+p.stock+' unidades · Mín. '+(p.minimum??'—')+' · '+esc(p.family)+'</small>','detail('+p.id+')')).join('')+'</details>':''}).join('')||empty}
 $('iq').oninput=render;render()
}
function adjust(id){
 if(!access('admin'))return
 let p=project().find(p=>p.id===id);if(!p)return
 show('Ajuste de inventario','<h3>'+esc(p.name)+'</h3><p>Stock registrado '+p.stock+'</p>'+field('count','Nuevo conteo físico',Math.max(0,p.stock),'number','min="0" step="any"')+field('reason','Motivo')+'<p id="delta"></p>'+btn('Confirmar conteo','commitAdjust('+id+')','orange')+field('minimum','Stock mínimo',p.minimum??0,'number','min="0"')+btn('Guardar mínimo','commitMinimum('+id+')'))
 $('count').oninput=()=>$('delta').textContent='Diferencia: '+(num('count')-p.stock);$('count').oninput()
}
async function commitAdjust(id){let p=project().find(x=>x.id===id),count=num('count'),reason=val('reason').trim();if(!Number.isFinite(count)||count<0||!reason||val('count')==='')return AurisUI.notice('Conteo físico y motivo requeridos');if(await AurisUI.confirm('¿Confirmar diferencia de '+(count-p.stock)+' unidades?')&&queue('adjust',{id,sku:p.sku,count,before:p.stock,reason}))detail(id)}
function commitMinimum(id){let p=project().find(x=>x.id===id),minimum=num('minimum');if(minimum<0||!Number.isFinite(minimum))return AurisUI.notice('Mínimo inválido');if(queue('minimum',{id,sku:p.sku,minimum}))detail(id)}
const columns=k=>['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra',...(k==='compras'?['Documento','Fecha','Observaciones','CostoBruto','Subtotal','Impuesto','Total']:['Familia','Marca','Margen','IVAVenta','CostoBruto','PrecioNeto','PrecioFinal'])]
const csv=rows=>rows.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\n')
function parseCSV(text){
 let sep=text.split(/\r?\n/)[0].includes(';')?';':',',rows=[],row=[],cell='',quoted=false
 for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(!quoted&&c===sep){row.push(cell);cell=''}else if(!quoted&&c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell=''}else cell+=c}
 if(quoted)throw Error('CSV con comillas abiertas');if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row)}return rows
}
function parseFile(raw){
 let bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
 if(bytes[0]!==80||bytes[1]!==75)return parseCSV(new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/,''))
 let sum=0;let files=fflate.unzipSync(bytes,{filter:f=>{if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(f.name))return false;sum+=f.originalSize;if(sum>20000000)throw Error('Excel demasiado grande');return true}})
 let xml=x=>new DOMParser().parseFromString(new TextDecoder().decode(x),'application/xml')
 const nodes=(s,n)=>[...s.getElementsByTagNameNS('*',n)]
 const strings=files['xl/sharedStrings.xml']?nodes(xml(files['xl/sharedStrings.xml']),'si').map(x=>nodes(x,'t').map(t=>t.textContent).join('')):[]
 if(!files['xl/worksheets/sheet1.xml'])throw Error('Hoja 1 no encontrada')
 let result=[]
 for(let row of nodes(xml(files['xl/worksheets/sheet1.xml']),'row')){
  let r=[]
  for(let c of nodes(row,'c')){let col=(c.getAttribute('r')||'A').match(/^[A-Z]+/)[0].split('').reduce((s,k)=>s*26+k.charCodeAt(0)-64,0)-1;if(col>50)continue
   let value=nodes(c,'v')[0]?.textContent||'',type=c.getAttribute('t')
   if(nodes(c,'f').length)value='='+nodes(c,'f')[0].textContent
   else if(type==='s')value=strings[Number(value)]||''
   else if(type==='inlineStr')value=nodes(c,'t').map(t=>t.textContent).join('')
   r[col]=value
  }result.push(Array.from({length:r.length},(_,i)=>r[i]??''));if(result.length>5001)throw Error('Máximo 5000 filas')
 }return result
}
function suppliers(){let x=(db.suppliers||[]).map(p=>p.name);for(let r of db.ops.filter(live))if(r.d.kind==='partner'&&r.d.data.supplier&&!x.includes(r.d.data.name))x.push(r.d.data.name);return x}
function rulesNow(){return db.ops.filter(r=>live(r)&&r.d.kind==='rules').at(-1)?.d.data.rules||db.rules||[]}
function marginFor(sku,family,brand,supplier){
 let r=rulesNow(),vals={sku,family,brand,supplier,general:''}
 for(let type of ['sku','family','brand','supplier','general']){let x=r.find(r=>r.type===type&&(type==='general'||r.value===vals[type]));if(x)return x.margin}
 return ''
}
function taxOptions(kind){return [...new Set((db.taxes||[]).filter(t=>t.type===kind&&!t.include&&t.amount>=0).map(t=>String(t.amount)))].sort()}
function productForm(id=0){
 if(!access('admin'))return
 let p=project().find(x=>x.id===id)||{},isEdit=!!id
 show(isEdit?'Editar producto':'Registrar producto',field('psku','SKU',p.sku)+field('pbar','Código de barras',p.bar)+field('pname','Descripción',p.name)+sel('pfam','Familia',['',...(db.families||[])],p.family)+field('pbrand','Marca',p.brand)+sel('psup','Proveedor',['',...suppliers()],p.supplier)+field('pcost','Costo neto',p.cost??'','number','min="0" step="any"')+
 (isEdit?field('pprice','Precio unitario Odoo',p.price,'number','min="0" step="any"')+sel('pactive','Estado',[{id:'true',name:'Activo'},{id:'false',name:'Inactivo'}],String(p.active)):field('pqty','Stock inicial',0,'number','min="0" step="any"')+sel('ptax','IVA compra obligatorio',['19'],'19')+field('pmargin','Margen % (vacío: usar regla)','','number','min="0" step="any"')+sel('psale','IVA venta obligatorio',['19'],'19'))+btn('Guardar ficha','productCommit('+id+')','orange'))
}
async function productCommit(id){
 let sku=val('psku').trim(),bar=val('pbar').trim(),name=val('pname').trim(),family=val('pfam'),brand=val('pbrand').trim(),supplier=val('psup'),cost=num('pcost')
 if(!sku||!bar||!name||!family||!brand||!supplier||val('pcost')===''||!Number.isFinite(cost)||cost<0)return AurisUI.notice('Complete la ficha con datos reales.')
 if(id){
  let p=project().find(p=>p.id===id),price=num('pprice')
  if(!Number.isFinite(price)||price<0||!await AurisUI.confirm('¿Guardar cambios?'))return
  if(queue('edit_product',{id,version:p.version,sku,bar,name,family,brand,supplier,cost,price,active:val('pactive')==='true'}))catalog('buscar',true)
 }else{
  let m=val('pmargin')||marginFor(sku,family,brand,supplier)
  batchPreview('productos',[columns('productos'),[sku,bar,name,val('pqty'),supplier,val('pcost'),val('ptax'),family,brand,m,val('psale'),'','','']])
 }
}
function batchForm(mode){
 if(!access('admin'))return
 fileContext=mode
 if(mode==='productos')return workbookMenu064()
 show('Carga masiva de '+mode,btn('Descargar plantilla Excel',"downloadTemplate('"+mode+"')")+btn('Importar Excel o CSV','Caja.pick()')+btn('Ingresar CSV manual','manualBatch()')+'<p>Los datos se validan sobre el catálogo local y nuevamente en Odoo. Hasta 5000 filas.</p>')
}
function downloadTemplate(mode){Caja.export(mode+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',Caja.template(mode))}
function manualBatch(){show('CSV de '+fileContext,'<textarea id="csv" rows="9">'+esc(csv([columns(fileContext)]))+'</textarea>'+btn('Validar CSV','manualPreview()'))}
function manualPreview(){try{batchPreview(fileContext,parseCSV(val('csv')))}catch(e){AurisUI.notice(e.message)}}
window.fileReply=raw=>{try{if(fileContext==='workbook')return workbookPreview064(raw);if(fileContext==='review'){let data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))));window.reviewRows=data.filter(r=>r.d&&!r.d.kind&&Array.isArray(r.d.items));reviewForm()}else batchPreview(fileContext,parseFile(raw))}catch(e){AurisUI.notice(e.message)}}
function batchPreview(mode,rows){
 let hdr=columns(mode),buy=mode==='compras',ps=project()
 if(!rows.length||hdr.some((h,i)=>rows[0][i]!==h)||rows.length<2||rows.length>5001)return AurisUI.notice('Use la plantilla exacta. Máximo 5000 filas.')
 let body=rows.slice(1).filter(r=>r.some(x=>String(x??'').trim())).map(r=>hdr.map((_,i)=>String(r[i]??'').trim())),errors=[],preview=[],sum=0,units=0,keys=new Set(),bars=new Set(),skus=new Set()
 if(!body.length)return AurisUI.notice('Archivo sin registros')
 body.forEach((r,i)=>{
  let [sku,bar,name,n,sup,cost,tax]=r,issues=[],q=nval(n),c=nval(cost),t=nval(tax),p=ps.find(p=>p.sku===sku)
  if(!sku||!bar||!name)issues.push('Falta SKU, código o descripción')
  if(r.some(x=>x.startsWith('=')))issues.push('Fórmulas no admitidas; ingrese valores')
  let k=buy?sku+'|'+sup+'|'+r[7]:sku
  if(keys.has(k)||!buy&&bars.has(bar))issues.push('Duplicado en archivo')
  keys.add(k);bars.add(bar)
  if(buy&&(!p||p.bar!==bar||!p.active))issues.push('SKU/código no coincide')
  if(!buy&&(p||ps.some(p=>p.bar===bar)))issues.push('SKU o código existente')
  if(!suppliers().includes(sup))issues.push('Proveedor no configurado')
  if(!n||!Number.isFinite(q)||q<(buy?0.000001:0)||!cost||!Number.isFinite(c)||c<=0)issues.push('Cantidad o costo inválido')
  if(!tax||!taxOptions('purchase').includes(String(t)))issues.push('IVA compra no configurado')
  let gross=c*(1+t/100),expected
  if(buy){
   if(/^\d{5}(\.0+)?$/.test(r[8]))r[8]=new Date(Date.UTC(1899,11,30)+Number(r[8])*86400000).toISOString().slice(0,10)
   if(!r[7]||!/^\d{4}-\d{2}-\d{2}$/.test(r[8])||isNaN(Date.parse(r[8])))issues.push('Documento y fecha AAAA-MM-DD requeridos')
   expected=[gross,q*c,q*c*t/100,q*gross]
  }else{
   if(!db.families?.includes(r[7])||!r[8])issues.push('Familia o marca no configurada')
   if(!r[9])r[9]=String(marginFor(sku,r[7],r[8],sup))
   let m=nval(r[9]),st=nval(r[10])
   if(t!==19||st!==19)issues.push('IVA de compra y venta del 19% obligatorio');if(!r[9]||!Number.isFinite(m)||m<0||m>10000||!r[10]||!taxOptions('sale').includes(String(st)))issues.push('Margen o IVA venta inválido')
   let price=c*(1+m/100),fg=clp(price*(1+st/100))
   expected=[gross,price,price*(1+st/100)]
   preview.push({id:-(Date.now()*1000+i),sku,bar,name,stock:q,available:q,price,gross:fg,net:clp(price),tax:fg-clp(price),cost:c,family:r[7],brand:r[8],supplier:sup,tax_included:false,sale_tax_configured:true,sale_tax_labels:[st+' %'],purchase_tax_configured:true,purchase_tax_labels:[t+' %'],purchase_tax:clp(c*t/100),purchase_gross:clp(gross),minimum:Math.min(q,Math.ceil(q*.2)),target:q,reorder_qty:0,active:true,created:stamp(),last:'Alta por sincronizar'})
  }
  expected.forEach((v,j)=>{let idx=r.length-expected.length+j;if(r[idx]&&(!Number.isFinite(nval(r[idx]))||Math.abs(nval(r[idx])-v)>.5))issues.push('Importe '+hdr[idx]+' no coincide')})
  units+=q||0;sum+=(q||0)*(gross||0);if(issues.length)errors.push({row:i+2,sku,issues})
 })
 // Recheck duplicates in both rows before allowing a batch.
 batchDraft={mode,rows:[hdr,...body],preview,errors}
 show('Vista previa de '+mode,'<p>'+body.length+' filas · '+units+' unidades · Costo bruto '+money(sum)+'</p><p>'+errors.length+' filas con errores</p>'+errors.slice(0,100).map(e=>'<div class="cardline error">Fila '+e.row+' · '+esc(e.sku)+' · '+esc(e.issues.join(', '))+'</div>').join('')+'<div class="scroll">'+body.slice(0,100).map(r=>'<p>'+esc(r[0]+' · '+r[2]+' · '+r[3]+' u.')+'</p>').join('')+'</div>'+(errors.length?'':btn('Confirmar lote','batchCommit()','orange'))+btn('Corregir CSV','editBatch()')+btn('Cancelar',"batchForm('"+mode+"')"))
}
function editBatch(){fileContext=batchDraft.mode;show('Corregir lote','<textarea id="csv" rows="12">'+esc(csv(batchDraft.rows))+'</textarea>'+btn('Validar nuevamente','manualPreview()'))}
async function batchCommit(){if(!batchDraft||batchDraft.errors.length||!await AurisUI.confirm('¿Registrar '+(batchDraft.rows.length-1)+' filas?'))return;let b=batchDraft;batchDraft=null;if(queue('batch',{mode:b.mode,raw:b64(csv(b.rows))},b.mode==='compras'?b.rows.slice(1).map(r=>({sku:r[0],name:r[2],qty:nval(r[3]),supplier:r[4],cost:nval(r[5]),tax:nval(r[6]),doc:r[7],date:r[8],product:project().find(p=>p.sku===r[0])?.id})):b.preview)){pendingList()}}
function purchaseForm(){
 if(!access('admin'))return
 show('Registrar compra',field('buyq','SKU exacto')+sel('buysup','Proveedor',['',...suppliers()])+field('buydoc','Número de documento')+field('buydate','Fecha',new Date().toISOString().slice(0,10),'date')+field('buyqty','Cantidad',1,'number','min="0" step="any"')+field('buycost','Costo neto unitario','','number','min="0" step="any"')+sel('buytax','IVA compra',taxOptions('purchase'),'19')+field('buynote','Observaciones')+btn('Validar compra','purchaseCommit()','orange')+btn('Carga masiva de compras',"batchForm('compras')")+btn('Recepciones pendientes','receipts()'))
}
function purchaseCommit(){let p=products().find(p=>p.sku===val('buyq').trim());if(!p)return AurisUI.notice('SKU no encontrado');batchPreview('compras',[columns('compras'),[p.sku,p.bar,p.name,val('buyqty'),val('buysup'),val('buycost'),val('buytax'),val('buydoc'),val('buydate'),val('buynote'),'','','','']])}
function receipts(){
 if(!access('admin'))return
 let rows=(db.receipts||[]).filter(p=>!db.ops.some(r=>live(r)&&r.d.kind==='receipt'&&r.d.data.id===p.id))
 show('Recepciones pendientes','<p>Recepciones de órdenes y de compras registradas en contingencia.</p>'+pendingPurchases().map((p,i)=>btn(esc(p.doc)+' · '+esc(p.supplier)+'<small>Compra local · '+p.lines.length+' líneas</small>','receiveLocal('+i+')')).join('')+ (rows.map(p=>btn(esc(p.name)+' · '+esc(p.supplier)+'<small>'+p.lines.length+' líneas · '+esc(p.doc)+'</small>','receiptForm('+p.id+')')).join('')||empty))
}
function receiptForm(id){
 let p=db.receipts.find(p=>p.id===id);if(!p||!access('admin'))return
 show('Recepción '+esc(p.name),'<p>'+esc(p.supplier)+'</p>'+p.lines.map(m=>field('r'+m.id,esc(m.sku+' · '+m.name+' (pendiente '+m.qty+')'),m.qty,'number','min="0" max="'+m.qty+'" step="any"')).join('')+btn('Confirmar mercadería recibida','receiveCommit('+id+')','orange'))
}
async function receiveCommit(id){let p=db.receipts.find(p=>p.id===id),lines=p.lines.map(m=>({id:m.id,qty:num('r'+m.id),version:m.version}));if(lines.some((l,i)=>!Number.isFinite(l.qty)||l.qty<0||l.qty>p.lines[i].qty)||!lines.some(r=>r.qty>0))return AurisUI.notice('Cantidades inválidas');if(await AurisUI.confirm('¿Confirmar el conteo recibido? Odoo generará el pendiente restante.')&&queue('receipt',{id,lines},lines.map((l,i)=>({product:p.lines[i].product,qty:l.qty}))))receipts()}
function contacts(){
 if(!access('admin'))return
 show('Clientes y proveedores','<input id="cq" placeholder="Buscar nombre o RUT">'+btn('Nuevo contacto','contactForm()')+'<div id="clist"></div>')
 function render(){let q=val('cq').toLowerCase();$('clist').innerHTML=(db.partners||[]).filter(p=>[p.name,p.vat,p.phone].join(' ').toLowerCase().includes(q)).map(p=>btn(esc(p.name)+'<small>'+esc(p.vat)+' · '+(p.supplier?'Proveedor ':'')+(p.customer?'Cliente':'')+(p.active?'':' · Inactivo')+'</small>','contactForm('+p.id+')')).join('')||empty}
 $('cq').oninput=render;render()
}
function contactForm(id=0){let p=(db.partners||[]).find(p=>p.id===id)||{};show('Ficha contacto',field('cname','Nombre',p.name)+field('cvat','RUT',p.vat)+field('cphone','Teléfono',p.phone)+field('cemail','Correo',p.email,'email')+'<label><input type="checkbox" id="csup" '+(p.supplier?'checked':'')+'> Proveedor</label><label><input type="checkbox" id="ccust" '+(p.customer||!id?'checked':'')+'> Cliente</label><label><input type="checkbox" id="cactive" '+(p.active||!id?'checked':'')+'> Activo</label>'+btn('Guardar contacto','contactCommit('+id+')'))}
function contactCommit(id){let p=(db.partners||[]).find(p=>p.id===id)||{},data={id,version:p.version,name:val('cname').trim(),vat:val('cvat').trim(),phone:val('cphone'),email:val('cemail'),supplier:$('csup').checked,customer:$('ccust').checked,active:$('cactive').checked};if(!data.name||!data.supplier&&!data.customer)return AurisUI.notice('Nombre y tipo obligatorios');if(queue('partner',data))contacts()}
function marginForm(){if(!access('admin'))return;show('Configurar márgenes','<p>Prioridad: SKU, familia, marca, proveedor y general. Las reglas se aplican a altas con margen vacío. No recalculan precios existentes.</p><textarea id="mr" rows="10">'+esc(rulesNow().map(r=>[r.type,r.value,r.margin].join(';')).join('\n'))+'</textarea><small>Una regla por línea. Ejemplo: sku;F001;25</small>'+btn('Guardar reglas','marginCommit()'))}
async function marginCommit(){let rules=val('mr').split(/\r?\n/).filter(x=>x.trim()).map(x=>{let [type,value,margin]=x.split(';');return{type,value:value??'',margin:nval(margin)}});let ids=rules.map(r=>r.type+'|'+r.value);if(new Set(ids).size!==ids.length||rules.some(r=>!['sku','family','brand','supplier','general'].includes(r.type)||r.type!=='general'&&!r.value||!Number.isFinite(r.margin)||r.margin<0||r.margin>10000))return AurisUI.notice('Reglas inválidas o duplicadas');if(await AurisUI.confirm('¿Guardar reglas sin cambiar precios existentes?')&&queue('rules',{rules}))marginForm()}
function reports(){
 if(!access('admin'))return
 show('Reportes',sel('rk','Consulta',['ventas','compras','movimientos','inventario','stock bajo','stock negativo','rentabilidad','pendientes'])+field('from','Desde','','date')+field('to','Hasta','','date')+field('rf','SKU, producto, proveedor, marca o familia')+btn('Consultar','drawReport()')+btn('Exportar CSV','reportExport()')+'<div id="report"></div>');drawReport()
}
function reportRows(){
 let k=val('rk'),rows
 if(k==='inventario'||k==='stock bajo'||k==='stock negativo')rows=project().filter(p=>k==='inventario'||k==='stock bajo'&&p.minimum!=null&&p.stock<=p.minimum||k==='stock negativo'&&p.stock<0).map(p=>({sku:p.sku,producto:p.name,proveedor:p.supplier,marca:p.brand,familia:p.family,cantidad:p.stock,minimo:p.minimum,fecha:p.created}))
 else if(k==='pendientes')rows=pending().map(r=>({fecha:r.d.created,referencia:r.d.key,tipo:r.d.kind||'venta',estado:r.error||'Pendiente'}))
 else{
  rows=[...(db.reports?.[k==='rentabilidad'?'ventas':k]||[])]
  if(k==='compras')for(let r of db.ops.filter(x=>live(x)&&x.d.kind==='batch'&&x.d.data.mode==='compras'))for(let p of r.preview||[])rows.push({fecha:p.date,referencia:p.doc,sku:p.sku,producto:p.name,proveedor:p.supplier,cantidad:p.qty,neto:p.cost*p.qty,iva:p.cost*p.qty*p.tax/100,total:p.cost*p.qty*(1+p.tax/100),estado:'local'})
  if(k==='movimientos')for(let r of db.ops.filter(x=>live(x)&&['adjust','receipt','receipt_new'].includes(x.d.kind))){if(r.d.kind==='adjust'){let a=r.d.data;rows.push({fecha:r.d.created,referencia:r.d.key,sku:a.sku,cantidad:a.count-a.before,estado:'local'})}else for(let x of r.preview||[])rows.push({fecha:r.d.created,referencia:r.d.key,sku:x.sku||project().find(p=>p.id===x.product)?.sku,cantidad:x.qty,estado:'local'})}
  if(k==='ventas'||k==='rentabilidad')for(let t of ticketList().filter(t=>['Pagado local','Pago por sincronizar'].includes(t.status)))for(let i of t.items){let p=project().find(p=>p.id===i.id);rows.push({fecha:t.date,referencia:t.ref||t.key,sku:i.sku,producto:i.name,proveedor:p?.supplier,marca:p?.brand,familia:p?.family,cantidad:i.qty,neto:i.net,total:i.total,iva:i.total-i.net,costo:p?.cost==null?null:p.cost*i.qty,utilidad:p?.cost==null?null:i.net-p.cost*i.qty,estado:'local'})}
 }
 let q=val('rf').toLowerCase(),from=val('from'),to=val('to')
 return rows.filter(r=>(!from||String(r.fecha).slice(0,10)>=from)&&(!to||String(r.fecha).slice(0,10)<=to)&&(!q||Object.values(r).join(' ').toLowerCase().includes(q)))
}
function drawReport(){let rows=reportRows();$('report').innerHTML=rows.length?'<p>'+rows.length+' registros · Total '+money(rows.reduce((s,r)=>s+(r.total||0),0))+' · Utilidad conocida '+money(rows.reduce((s,r)=>s+(r.utilidad||0),0))+'</p>'+rows.slice(0,200).map(r=>'<div class="cardline">'+Object.entries(r).map(([k,v])=>'<small>'+esc(k)+' · '+esc(v??'—')+'</small>').join('')+'</div>').join('')+(rows.length>200?'<small>La exportación incluye todos los resultados.</small>':''):'NO HAY REPORTES DISPONIBLES PARA LOS FILTROS SELECCIONADOS'}
function reportExport(){let rows=reportRows();if(!rows.length)return AurisUI.notice(empty);let keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];const safe=v=>typeof v==='string'&&/^[=+@\-]/.test(v)?"'"+v:v;Caja.export(val('rk')+'.csv','text/csv',b64(csv([keys,...rows.map(r=>keys.map(k=>safe(r[k]??'')))])))}
function printerForm(){
 let bt=[];try{bt=JSON.parse(Caja.bluetooth())}catch(e){}
 show('Configuración de impresoras',sel('ptype','Conexión',[{id:'android',name:'Servicios Android / PDF'},{id:'tcp',name:'WiFi o Ethernet ESC/POS'},{id:'bt',name:'Bluetooth clásico ESC/POS'}],printer.type||'android')+field('pip','IP local',printer.ip||'')+field('pport','Puerto TCP',printer.port||9100,'number')+sel('pbt','Bluetooth emparejado',[{id:'',name:'Seleccionar'},...bt.map(x=>({id:x.address,name:x.name||x.address}))],printer.bt)+sel('paper','Ancho papel',[58,80],printer.paper||80)+field('copies','Copias',printer.copies||1,'number','min="1" max="5"')+'<label><input id="cut" type="checkbox" '+(printer.cut?'checked':'')+'> Corte automático si es compatible</label>'+btn('Guardar configuración','savePrinter()')+btn('Impresión de prueba','testPrinter()')+btn('Emparejar Bluetooth / BLE','Caja.bluetoothSettings()')+btn('Configurar servicios Android (USB, WiFi y controladores)','Caja.printerSettings()')+'<p>BLE, NFC y USB requieren un servicio de impresión compatible. NFC puede servir para emparejar. Compruebe las especificaciones de su impresora.</p>')
}
function savePrinter(){printer={type:val('ptype'),ip:val('pip').trim(),port:num('pport'),bt:val('pbt'),paper:num('paper'),copies:num('copies'),cut:$('cut').checked};if(!Number.isInteger(printer.copies)||printer.copies<1||printer.copies>5||printer.type==='tcp'&&(!printer.ip||!Number.isInteger(printer.port)||printer.port<1||printer.port>65535)||printer.type==='bt'&&!printer.bt)return AurisUI.notice('Configuración incompleta');localStorage.setItem('printer',JSON.stringify(printer));return true}
function sendThermal(text){if(!printer.type||printer.type==='android'){Caja.print();return}let width=printer.paper===58?32:48;let wrapped=text.split('\n').flatMap(l=>{let a=[];while(l.length>width){a.push(l.slice(0,width));l=l.slice(width)}return [...a,l]}).join('\n');Caja.thermal(printer.type,printer.type==='tcp'?printer.ip:printer.bt,printer.port||9100,wrapped,!!printer.cut,printer.copies||1)}
function thermalReceipt(){let t=ticketByKey(window.currentTicket);if(t)sendThermal(receiptText(t))}
function testPrinter(){if(!savePrinter())return;show('Prueba de impresión','<h3>AURIS SPA</h3><p>Prueba de impresora '+esc(printer.paper)+' mm</p><p>'+esc(format(stamp()))+'</p>');sendThermal('AURIS SPA\nPRUEBA DE IMPRESION\nPapel '+printer.paper+' mm\n'+format(stamp()))}
function panel(){
 if(!access())return
 show('Panel de control',btn('Buscar','catalog(\'buscar\')')+btn('Mis ventas','historyList()')+btn('Gestión comercial y caja','Caja.online()')+btn('Estado del sistema',"show('Estado del sistema','<p>'+esc(msg)+'</p><p>Conexión: '+esc(Caja.mode())+'</p><p>Operaciones pendientes: '+pending().length+'</p>')")+btn('Consultar vouchers',"historyList('all')")+btn('Inventario','inventory()')+btn('Productos registrados',"catalog('buscar',true)")+btn('Ventas y reportes','reports()')+btn('Operaciones pendientes','pendingList()')+btn('Configuración de impresoras','printerForm()')+btn('Ayuda',"show('Ayuda','<p>Consulta ventas, inventario y operaciones desde el panel de control.</p>')")+btn('Pruebas y plantillas Excel','workbookMenu064()')+(db.admin?btn('Usuarios y perfiles','users060()'):'')+btn('Buscar actualizaciones · v'+VERSION,'updateMenu()'))
}
async function logout(){
 if(busy)return
 if(pending().length)return AurisUI.notice('Sincroniza los pendientes antes de cerrar sesión. Puedes bloquear la pantalla del dispositivo.')
 if(!await AurisUI.confirm('¿Cerrar la sesión de Odoo y de la caja?'))return
 db.loggedOut=true;unlocked=false;cart={};save();Caja.logout();if($('panel').open)$('panel').close();msg='Sesión cerrada';draw()
}
let updateRequest=0,updateTimeout=null,updateReady=false,updateMode='';
function updateMenu(){
 show('Buscar actualizaciones','<p>Versión instalada: <b>'+esc(VERSION)+'</b></p><p>Versión disponible: <b id="otaAvailable">Sin consultar</b></p><p id="otaStatus" role="status" aria-live="polite"></p><button type="button" class="row" id="otaCheck">Buscar actualizaciones</button><button type="button" class="print" id="otaInstall" hidden>Actualizar APK</button>','updates');
 $('otaCheck').onclick=checkUpdates;
 $('otaInstall').onclick=()=>{if(page!=='updates'||!updateReady||updateMode!==Caja.mode()||manualOffline()||!networkAvailable())return checkUpdates();if(pending().length)return AurisUI.notice('Sincroniza las operaciones pendientes antes de actualizar.');Caja.download()};
 checkUpdates();
}
function checkUpdates(){
 clearTimeout(updateTimeout);const request=String(++updateRequest);
 updateReady=false;updateMode=Caja.mode();$('otaInstall').hidden=true;$('otaAvailable').textContent='Sin consultar';$('otaCheck').disabled=false;
 if(manualOffline()||!networkAvailable()){$('otaStatus').textContent='Sin conexión. Activa Internet o WiFi para buscar actualizaciones.';return}
 $('otaStatus').textContent='Buscando actualizaciones…';$('otaCheck').disabled=true;
 updateTimeout=setTimeout(()=>window.manualUpdateReply(request,'',false,'Tiempo de espera agotado. Reintenta.'),30000);
 try{Caja.checkUpdate(request)}catch{window.manualUpdateReply(request,'',false,'No se pudo iniciar la consulta. Reintenta.')}
}
window.manualUpdateReply=(request,v,newer,error)=>{
 if(String(request)!==String(updateRequest)||page!=='updates')return;
 clearTimeout(updateTimeout);updateRequest++;$('otaCheck').disabled=false;
 if(error||updateMode!==Caja.mode()||manualOffline()||!networkAvailable()||!v||typeof newer!=='boolean'){
  updateReady=false;$('otaInstall').hidden=true;$('otaAvailable').textContent='No disponible';$('otaStatus').textContent=error||'La conexión cambió. Reintenta.';return
 }
 $('otaAvailable').textContent=v;updateReady=newer;$('otaInstall').hidden=!newer;
 $('otaStatus').textContent=newer?'Hay una actualización disponible.':'No hay una versión superior disponible.';
 $('update').hidden=!newer;
};
window.updateReply=(v,newer)=>{if(manualOffline()||!v||typeof newer!=='boolean')return;$('update').hidden=!newer;$('update').textContent=newer?'¡Actualización disponible! · Actualizar APK':'APK actualizada · v'+esc(v)}
$('update').onclick=()=>Caja.download()\nsetInterval(()=>{if(!manualOffline()&&networkAvailable())try{Caja.version()}catch{}},60000)
$('open').onclick=()=>Caja.online()
$('logout').onclick=logout
$('refresh').onclick=()=>sync()
document.querySelectorAll('[data-a],[data-page]').forEach(el=>el.onclick=e=>{
 e.preventDefault();let a=el.dataset.a||el.dataset.page
 if(a==='panel')panel()
 else if(a==='inicio')$('panel').close()
 else if(a==='sell')shop()
 else if(['buscar','precio','stock'].includes(a))catalog(a)
 else if(['ventas','voucher','history'].includes(a))historyList()
 else if(a==='pending')pendingList()
 else if(a==='all')catalog('buscar',true)
 else if(a==='low')inventory('low')
 else if(a==='ayuda')show('Ayuda','<p>Inicia sesión en Odoo y sincroniza una vez. No se solicita una clave adicional. La caja usa el último catálogo durante una caída del servidor. En Inicio, activa el modo offline manual para pausar el envío aunque tengas conexión. El modo se conserva al cerrar la APK. Cuando vuelvas a conexión, se enviarán los pendientes automáticamente. Las existencias son estimadas hasta sincronizar. El voucher pendiente reserva; el stock físico se descuenta solo al registrar el pago.</p><p>Revisa los conflictos sin repetir cobros. Los administradores pueden registrar compras e inventario. Se necesita conexión para autorizar pagos bancarios y gestionar cuentas de Odoo.</p><p>Versión '+VERSION+'</p>')
})
async function changeConnection(next){
 if(busy||next===Caja.mode()){draw();return false}
 if(!['public','local','offline'].includes(next)){draw();return false}
 if(next==='offline'&&!authorizedLocal()){
  AurisUI.notice('Primero inicia sesión y sincroniza los datos en Odoo.');draw();return false
 }
 if(!Caja.select(next)){AurisUI.notice('No se pudo guardar el modo de conexión.');draw();return false}
 if(next==='offline'){msg='Offline manual';draw();return true}
 msg='Cambiando conexión…';draw()
 sync();return true
}
$('connection').value=Caja.mode()
$('connection').onchange=()=>changeConnection(val('connection'))
$('offlineToggle').onclick=()=>changeConnection(manualOffline()?Caja.previousMode():'offline')
draw();if(!db.loggedOut)sync()
setInterval(()=>{if(!db.loggedOut&&!manualOffline())sync()},60000);addEventListener('online',()=>{if(!db.loggedOut&&!manualOffline())sync()});addEventListener('offline',()=>{if(!manualOffline()){msg='Offline · sin red';draw()}})
function pendingPurchases(){
 let groups=[]
 for(let r of db.ops.filter(x=>live(x)&&x.d.kind==='batch'&&x.d.data.mode==='compras')){
  let map={}
  for(let p of r.preview||[]){let k=p.supplier+'|'+p.doc;(map[k]??={purchase_key:r.d.key,supplier:p.supplier,doc:p.doc,lines:[]}).lines.push({...p})}
  for(let p of Object.values(map)){
   for(let rr of db.ops.filter(x=>live(x)&&x.d.kind==='receipt_new'&&x.d.data.purchase_key===p.purchase_key&&x.d.data.doc===p.doc))for(let i of rr.d.data.lines){let q=p.lines.find(l=>l.sku===i.sku);if(q)q.qty-=i.qty}
   p.lines=p.lines.filter(l=>l.qty>0);if(p.lines.length)groups.push(p)
  }
 }return groups
}
function receiveLocal(index){
 let p=pendingPurchases()[index];if(!p||!access('admin'))return
 window.localReceive=p
 show('Recibir compra local','<p>'+esc(p.doc)+' · '+esc(p.supplier)+'</p>'+p.lines.map((m,i)=>field('rl'+i,esc(m.sku+' · '+m.name+' (pendiente '+m.qty+')'),m.qty,'number','min="0" max="'+m.qty+'" step="any"')).join('')+btn('Confirmar recepción','receiveLocalCommit()','orange'))
}
async function receiveLocalCommit(){let p=window.localReceive,lines=p.lines.map((l,i)=>({sku:l.sku,qty:num('rl'+i)}));if(lines.some((l,i)=>!Number.isFinite(l.qty)||l.qty<0||l.qty>p.lines[i].qty)||!lines.some(l=>l.qty>0))return AurisUI.notice('Cantidades inválidas');if(await AurisUI.confirm('¿Confirmar recepción física?')&&queue('receipt_new',{purchase_key:p.purchase_key,supplier:p.supplier,doc:p.doc,lines},lines.map((l,i)=>({product:p.lines[i].product,sku:l.sku,qty:l.qty}))))receipts()}
function codePay(){
 if(!access('cash'))return
 show('Cobrar voucher','<p>Si fue emitido por otro teléfono sin red, ingrese UUID y total del voucher. Odoo validará los importes y esperará a recibir el voucher original.</p>'+field('ticketKey','UUID o número de voucher')+field('ticketTotal','Total recibido (CLP)','','number','min="1" step="1"')+btn('Escanear QR','scanTicket()')+'<div id="video"></div>'+btn('Continuar','codePayNext()','orange'))
}
function scanTicket(){pauseCamera();$('video').innerHTML='<video id="cam" muted playsinline></video>';reader=new ZXing.BrowserMultiFormatReader();reader.decodeFromVideoDevice(null,$('cam'),r=>{if(r&&reader){$('ticketKey').value=r.getText();pauseCamera()}}).catch(()=>AurisUI.notice('Revise permiso para cámara.'))}
function codePayNext(){let k=val('ticketKey').trim(),t=ticketByKey(k);if(t){if(t.status!=='Pendiente de pago')return AurisUI.notice('Voucher ya procesado');window.currentTicket=t.key;window.externalTicket=null;payForm();return}
 let amount=num('ticketTotal');if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)||!Number.isInteger(amount)||amount<=0)return AurisUI.notice('UUID y total válidos requeridos')
 if(db.ops.some(r=>r.d.kind==='pay'&&r.d.data.ticket===k))return AurisUI.notice('Ya hay un cobro registrado para ese código')
 window.currentTicket=k;window.externalTicket={key:k,total:amount};payForm()
}
function reviewForm(){
 if(!access('admin'))return
 let list=[...db.rows.filter(r=>live(r)&&r.error),...(window.reviewRows||[])];window.reviewChoices=list
 show('Conciliar venta con conflicto','<p>Revisión autorizada: conserva el precio pactado y comprueba los impuestos y el stock actual. Si el producto no tiene existencias, realiza un conteo físico antes de autorizar. No se simulan cobros.</p>'+btn('Importar JSON de pendientes de otro vendedor','pickReview()')+(list.map((r,i)=>'<div class="cardline"><b>'+esc(r.d.key)+'</b><p>'+money(r.sum)+' · '+esc(r.error||'Por revisar')+'</p>'+btn('Examinar','reviewSale('+i+')')+'</div>').join('')||empty))
}
function pickReview(){fileContext='review';Caja.pick()}
function reviewSale(i){
 let r=window.reviewChoices[i]
 show('Autorizar precio original','<p>'+esc(r.d.key)+'</p>'+r.d.items.map(p=>'<p>'+esc(p.name)+' · '+p.qty+' × '+money(p.gross)+'</p>').join('')+field('reviewReason','Motivo de autorización')+btn('Autorizar y sincronizar','reviewCommit('+i+')','orange'))
}
async function reviewCommit(i){let r=window.reviewChoices[i],reason=val('reviewReason').trim();if(!reason||!await AurisUI.confirm('¿Autorizar precio original y verificar existencias en Odoo?'))return;if(queue('review_sale',{sale:r.d,reason}))pendingList()}

let workbookDraft064=null;
function workbookMenu064(){
 if(!access('admin'))return;
 fileContext='workbook';workbookDraft064=null;
 show('Carga masiva · Excel AURIS', '<p>Libro de seis hojas. Prioridad: SKU → categoría → proveedor → general. Se importan productos nuevos con stock inicial; no se reproducen Entradas ni Salidas. Requiere conexión.</p>'+btn('Descargar plantilla Excel AURIS','workbookDownload064()','orange')+btn('Seleccionar libro .xlsx','Caja.pick()')+btn('Plantilla anterior / CSV','legacyProducts064()'));
}
function legacyProducts064(){fileContext='productos';show('Carga masiva · formato anterior',btn('Descargar plantilla anterior',"downloadTemplate('productos')")+btn('Importar Excel o CSV','Caja.pick()')+btn('Ingresar CSV manual','manualBatch()'))}
async function workbookDownload064(){
 if(!access('admin'))return;
 try{const r=await api('workbook_import',{template:true});if(!r?.raw)throw Error(r?.error||'Plantilla no disponible');Caja.export('Plantilla_AURIS_Ferreteria.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',r.raw)}catch(e){AurisUI.notice(e.message)}
}
async function workbookPreview064(raw){
 if(!access('admin'))return;
 try{show('Validando libro AURIS','<p>Consultando Odoo…</p>');const r=await api('workbook_import',{raw});if(!Array.isArray(r?.rows))throw Error(r?.error||'Respuesta inválida');
 workbookDraft064={raw,digest:r.digest,key:uuid(),count:r.count,errors:r.errors};
 show('Vista previa · Excel AURIS','<p>'+r.count+' productos válidos · '+r.errors.length+' errores · General '+r.general+'% · IVA '+r.iva+'%</p>'+(r.warnings||[]).map(x=>'<p class="muted">'+esc(x)+'</p>').join('')+r.errors.map(x=>'<p class="error">'+esc(x.sheet+' · fila '+x.row+' · '+x.sku+' · '+x.error)+'</p>').join('')+r.rows.map(x=>'<div class="cardline"><b>'+esc(x.sku+' · '+x.name)+'</b><small>'+esc(x.source)+' '+x.margin+'% · Neto '+money(x.net)+' · IVA '+money(x.iva)+' · Final '+money(x.total)+' · Stock '+x.n+' · Mínimo '+x.minimum+'</small></div>').join('')+(!r.errors.length&&r.count?btn('Confirmar importación','workbookCommit064()','orange'):'')+btn('Volver','workbookMenu064()'));
 }catch(e){AurisUI.notice(e.message);workbookMenu064()}
}
let workbookBusy064=false;
async function workbookCommit064(){
 if(!access('admin')||workbookBusy064||!workbookDraft064||workbookDraft064.errors.length)return;
 const b=workbookDraft064;workbookBusy064=true;
 try{if(!await AurisUI.confirm('¿Registrar '+b.count+' productos nuevos y reglas de margen?'))return;
 const r=await api('workbook_import',{raw:b.raw,commit:true,key:b.key,digest:b.digest});if(!r?.number)throw Error(r?.error||'Importación no confirmada; reintente el mismo lote');
 workbookDraft064=null;await sync();show('Importación registrada','<p>'+esc(r.number)+' · '+r.count+' productos nuevos confirmados en Odoo.</p>'+btn('Volver','workbookMenu064()'))
 }catch(e){AurisUI.notice(e.message)}finally{workbookBusy064=false}
}
