const call=(method,args)=>rpc('/web/dataset/call_kw/auris.ticket/'+method,{model:'auris.ticket',method,args,kwargs:{}})
const api=(op,d={})=>call('operate',[op,d])
const empty='NO HAY REGISTROS DISPONIBLES',btn=(k,t)=>'<button class="row" data-a="'+k+'">'+t+' <b>›</b></button>',fmt=t=>date(t).toLocaleString('es-CL',{timeZone:zone})
let catalog=[],meta={},basket={},lock=false,key,stream
const queueKey=()=> 'auris.buin.'+uid,queue=()=>JSON.parse(localStorage.getItem(queueKey())||'[]')
const low=p=>p.active&&p.minimum!==null&&p.stock<=p.minimum
const search=(s,all=catalog)=>{s=s.trim().toLowerCase();return s?all.filter(p=>[p.sku,p.bar,p.name].some(x=>x.toLowerCase().includes(s))).sort((a,b)=>score(a,s)-score(b,s)):[];function score(p,s){let k=p.sku.toLowerCase();return k===s?0:p.bar===s?1:k.startsWith(s)?2:k.includes(s)?3:4}}
async function refresh(){
 [board,catalog,meta]=await Promise.all([api('board'),api('catalog'),api('tickets')])
 $('total').textContent=sales.length;$('count').textContent=catalog.length;$('orders').textContent=catalog.filter(low).length;$('empty').textContent=tasks().length
}
const active=()=>catalog.filter(p=>p.active),get=id=>catalog.find(p=>p.id==id)
panel.addEventListener('close',stopCamera);
function display(t,h){stopCamera();$('title').textContent=t;content.innerHTML=h;panel.openPage();panel.scrollTop=0}
function rows(a,kind='detail'){return a.map(p=>btn(kind+':'+p.id,'<span>'+esc(p.sku)+' · '+esc(p.name)+' · '+esc(p.bar)+'<small>'+esc(p.brand)+' · '+esc(p.supplier)+'<br>'+qty(p.stock)+' '+esc(p.unit)+' · Disponible '+qty(p.available)+' · '+money(p.gross??p.price)+(p.minimum===null?' · Sin mínimo':' · Mín. '+p.minimum+' · Reponer al 100% '+(p.reorder_qty??0))+'</small></span>')).join('')||empty}
function find(mode){
 display(mode==='stock'?'Existencias por producto':titles[mode]||'Buscar producto','<input id="q" placeholder="'+(mode==='stock'?'BUSCAR PRODUCTO POR SKU':'BUSCAR POR SKU O DESCRIPCIÓN')+'"><div id="hits"></div>')
 $('q').oninput=()=>{$('hits').innerHTML=$('q').value.trim()?(rows(search($('q').value).slice(0,40))||'').replace(empty,'NO SE ENCONTRARON PRODUCTOS'):''};$('q').focus()
}
function stopCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null}
panel.addEventListener('close',stopCamera)
async function camera(){
 if(!window.BarcodeDetector)throw Error('Lector no disponible en este navegador. Utiliza búsqueda manual.')
 const reader=new BarcodeDetector()
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
 const video=$('cam');video.srcObject=stream;await video.play()
 while(stream&&video.isConnected){let list=await reader.detect(video);if(list.length){stopCamera();$('q').value=list[0].rawValue;$('q').oninput();break}await new Promise(r=>setTimeout(r,300))}
}
async function sell(){
 const last=sales.length?await read('pos.order.line',[['order_id','in',sales.map(x=>x.id)]],['product_id','order_id'],{order:'id desc',limit:3}):[]
 sessionStorage.aurisLast=JSON.stringify(last);let recent=last.map(x=>get(x.product_id[0])).filter(p=>p?.active)
 display('Nueva venta (POS)','<input id="q" placeholder="BUSCAR POR SKU O DESCRIPCIÓN"><div id="hits"></div><button class="print" data-a="camera">Activar cámara</button> <button data-a="pause">Pausar cámara</button><video id="cam" playsinline muted style="width:100%;height:auto;max-height:120px;display:none"></video><h3>Últimos 3 productos vendidos</h3>'+(recent.length?rows(recent,'add'):'AÚN NO EXISTEN PRODUCTOS VENDIDOS')+'<h3>Detalle de la venta</h3><div id="basket"></div>')
 $('q').oninput=()=>{$('hits').innerHTML=$('q').value?rows(search($('q').value,active()).slice(0,20),'add'):''};draw()
}
function draw(){
 $('basket').innerHTML=Object.entries(basket).map(([id,n])=>'<div class="row"><span>'+esc(get(id).name)+'<br>'+n+' × '+money(get(id).gross??get(id).price)+' = '+money(n*(get(id).gross??get(id).price))+'</span><button data-a="add:'+id+'">Cantidad</button><button data-a="remove:'+id+'">×</button></div>').join('')+(Object.keys(basket).length?'<button class="print" data-a="emit">GENERAR VOUCHER</button>':'Carrito vacío')
}
function receipt(t){
 const d=t.data
 display('AURIS SPA · '+t.number,'<img src="/buin/banner.svg"><h3>VOUCHER DE PAGO – '+esc(t.status.toUpperCase())+'</h3>'+fmt(t.date)+' · '+esc(t.by)+(t.status==='Pendiente de pago'?'<p>Reserva hasta '+fmt(t.expiry)+'. Luego se revalida disponibilidad.</p>':'')+d.lines.map(x=>'<p>'+esc(x.sku)+' '+esc(x.name)+'<br>'+x.qty+' × '+money(x.total/x.qty)+' · '+money(x.total)+'</p>').join('')+'<p>Neto '+money(d.net)+' · IVA '+money(d.total-d.net)+'</p><h2>Total '+money(d.total)+'</h2><p>'+esc(d.method||'')+(d.payment_verification?.reference?' · Ref. '+esc(d.payment_verification.reference):'')+' '+esc(t.cashier||'')+' '+fmt(t.updated)+'</p><img style="max-width:124px" src="/report/barcode/QR/'+t.number+'?width=160&height=160"><p>Sin validez tributaria</p><button class="print" onclick="window.print()">Imprimir / PDF</button>'+(meta.cash&&t.status==='Pendiente de pago'?btn('payform067:'+t.id,'Confirmar pago y cerrar venta')+btn('cancel:'+t.id,'Anular'):''))
}
async function flush(wanted){let found
 for(const d of queue()){
 let res;try{res=await api('venta',d)}catch(e){localStorage.setItem(queueKey(),JSON.stringify(queue().map(x=>x.key===d.key?{...x,error:e.message}:x)));throw e};if(d.key===wanted)found=res
 localStorage.setItem(queueKey(),JSON.stringify(queue().filter(x=>x.key!==d.key)))
 }
 await refresh();return found
}
async function run(k){
 const [op,id,arg]=k.split(':'),p=get(id)
 if(['business','pending','status','turns','rotation'].includes(op))return operation(op,id)
 if(['buscar','precio','stock'].includes(op))return find(op)
 if(op==='retry'){await flush();return run('pending')}
 if(op==='sell')return sell()
 if(op==='camera'){$('cam').style.display='block';return camera()}
 if(op==='pause'){stopCamera();$('cam').style.display='none';return}
 if(op==='add'){
 const n=await AurisUI.prompt('Cantidad total · disponible '+p.available,basket[id]||1)
 if(n===null)return
 if(!(+n>0&&+n<=p.available))throw Error('Cantidad inválida o sin stock')
 basket[id]=+n;draw();return}
 if(op==='remove'){delete basket[id];draw();return}
 if(op==='emit'){if(queue().length)return run('localqueue');
 const d={key:crypto.randomUUID(),date:new Date().toLocaleString(),items:Object.entries(basket).map(([id,n])=>({id:+id,qty:n}))}
 localStorage.setItem(queueKey(),JSON.stringify([...queue(),d]));basket={};draw();$('empty').textContent=tasks().length
 try{receipt(await flush(d.key))}
 catch(e){await run('localqueue');throw e}return}
 if(op==='tickets'){
 display('Vouchers','<input id="q" placeholder="Número o estado"><div id="hits"></div>')
 $('q').oninput=()=>{$('hits').innerHTML=meta.rows.filter(t=>t.kind==='venta'&&(t.number+' '+t.status).toLowerCase().includes($('q').value.toLowerCase())).map(t=>btn('ticket:'+t.id,t.number+' · '+t.status+' · '+money(t.data.total))).join('')||empty};$('q').oninput();return}
 if(op==='ticket')return receipt(meta.rows.find(t=>t.id==id))
 if(op==='payform067'||op==='pay'||op==='mixed')return payForm067(+id)
 if(op==='cancel'){
 if(!await AurisUI.confirm(op==='pay'?'¿Confirmar pago recibido?':'¿Anular voucher?'))return
 let t=await api(op,{id,method:arg});await sync();return receipt(t)}
 if(op==='discard'){if(await AurisUI.confirm('¿Descartar el envío local? Comprueba primero si el voucher ya figura en caja.')){localStorage.setItem(queueKey(),JSON.stringify(queue().filter(x=>x.key!==id)));$('empty').textContent=tasks().length;return run('pending')}return}
 if(op==='localqueue')return display('Envíos locales','<button data-a="retry" class="print">Reintentar envío</button>'+queue().map(x=>'<p>Voucher · '+esc(x.date)+' · '+esc(x.key)+' · '+x.items.length+' líneas · Sin sincronizar · '+esc(x.error||'')+'</p>'+btn('discard:'+x.key,'Descartar solicitud local')).join('')||empty)
 if(op==='detail')return display(p.name,'<p>SKU '+esc(p.sku)+' · Código '+esc(p.bar)+'</p><p>'+esc(p.family)+' · '+esc(p.brand)+' · '+esc(p.supplier)+'</p><p>Registro '+fmt(p.created)+'</p><p>Stock '+p.stock+' '+esc(p.unit)+' · Reservado '+p.reserved+' · Disponible '+p.available+' · Mínimo '+(p.minimum??'sin configurar')+' · Objetivo '+(p.target??'—')+' · Reponer '+(p.reorder_qty??0)+' · '+(p.active?'Activo':'Inactivo')+'</p><p>Último movimiento '+esc(p.last)+'</p><p>Precio '+money(p.gross??p.price)+'</p>'+(meta.admin?'<p>Costo '+money(p.cost)+'</p>'+btn('adjust:'+id,'Ajustar')+btn('minimum:'+id,'Configurar mínimo'):''))
 if(['adjust','minimum'].includes(op)){
 let v=await AurisUI.prompt(op==='adjust'?'Conteo físico. Registrado: '+p.stock:'Mínimo');if(v===null||!v.trim())return
 let reason=op==='adjust'?await AurisUI.prompt('Motivo del ajuste'):'Mínimo'
 if(!reason||!await AurisUI.confirm((op==='adjust'?'Diferencia '+(+v-p.stock):'Mínimo '+v)+' · ¿Confirmar?'))return
 await api(op,{key:crypto.randomUUID(),id,count:v,minimum:v,before:p.stock,reason});await sync();return run('detail:'+id)}
 if(op==='report')return reports(id)
 if(op==='inventory'){
 const groups={}
 for(let p of active())groups[p.unit]=(groups[p.unit]||0)+p.stock
 return display('Inventario',btn('units','Unidades registradas · '+Object.entries(groups).map(([u,n])=>qty(n)+' '+esc(u)).join(', '))+btn('low','Stock bajo · '+catalog.filter(low).length)+btn('active','Productos activos · '+active().length)+btn('negative','Stock negativo · '+catalog.filter(p=>p.stock<0).length)+btn('stock','Existencias por producto'))}
 if(op==='units'){
 const a=active(),unique=f=>[...new Set(a.map(x=>x[f]))].sort()
 display('Detalle de unidades registradas','<p>'+a.length+' SKU · '+unique('supplier').filter(x=>x!=='SIN PROVEEDOR').length+' proveedores · '+unique('brand').filter(x=>x!=='SIN MARCA').length+' marcas</p>'+['supplier','brand','family'].map((f,i)=>'<select class="row" id="'+f+'"><option value="">'+['Proveedor','Marca','Familia'][i]+'</option>'+unique(f).map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>').join('')+'<div id="hits"></div>')
 const filter=()=>{$('hits').innerHTML=rows(a.filter(p=>['supplier','brand','family'].every(f=>!$(f).value||p[f]===$(f).value)).sort((a,b)=>(a.supplier+a.brand).localeCompare(b.supplier+b.brand)))}
 content.querySelectorAll('select').forEach(x=>x.onchange=filter);filter();return}
 if(['all','active','low','negative'].includes(op))return display(({all:'Productos registrados',active:'Productos activos',low:'Stock bajo',negative:'Stock negativo'})[op],rows(catalog.filter(p=>op==='all'||(op==='active'?p.active:op==='low'?low(p):p.stock<0))))
 if(op==='panel')return display('Panel de control',btn('buscar','Buscar')+btn('history','Mis ventas')+btn('business','Gestión comercial y caja')+btn('status','Estado del sistema')+btn('tickets','Consultar vouchers')+btn('inventory','Inventario')+btn('all','Productos registrados')+btn('history','Ventas y reportes')+btn('pending','Operaciones pendientes')+btn('printer','Configuración de impresoras')+'<button class="row" data-page="ayuda">Ayuda <b>›</b></button><a class="row" href="/buin/informe.html">Pruebas y plantillas Excel <b>›</b></a>'+(meta.admin?btn('users','Usuarios y perfiles')+btn('report:ventas','Ventas y rentabilidad')+btn('report:inventario','Reporte de inventario')+btn('report:movimientos','Movimientos de inventario')+btn('report:compras','Compras acumuladas')+btn('productos','Carga masiva de productos')+btn('compras','Carga masiva de compras')+'<a class="row" href="/odoo/purchase">Compras y recepciones ›</a><a class="row" href="/odoo/contacts">Clientes y proveedores ›</a><a class="row" href="/odoo/settings">Administración ›</a>':'') )
 if(op==='printer'){
 display('Configuración de impresoras','<p>Impresora del sistema o PDF. Selecciona el dispositivo en el diálogo de impresión.</p><select id="paper" class="row"><option>80mm</option><option>58mm</option></select><button class="print" onclick="window.print()">Prueba de impresión</button>')
 $('paper').value=localStorage.paper||'80mm';$('paper').onchange=()=>{localStorage.paper=$('paper').value;paper()};return}
 if(op==='history'){
 display('Ventas','Desde<input type="date" id="from">Hasta<input type="date" id="to"><button id="csv" class="print">Exportar CSV</button><div id="hits"></div>')
 let a=[]
 function filter(){a=sales.filter(o=>(!$('from').value||day(date(o.date_order))>=$('from').value)&&(!$('to').value||day(date(o.date_order))<=$('to').value))
 $('hits').innerHTML=a.length?'<p>'+a.length+' ventas · '+money(a.reduce((s,x)=>s+x.amount_total,0))+'</p>'+a.map(o=>'<button class="row" data-order="'+o.id+'">'+esc(o.pos_reference)+' · '+fmt(o.date_order)+' · '+money(o.amount_total)+'</button>').join(''):'NO HAY REPORTES DISPONIBLES PARA LOS FILTROS SELECCIONADOS'}
 $('from').oninput=$('to').oninput=filter;filter()
 $('csv').onclick=()=>save(new Blob(['\ufeffOperación;Fecha;Neto;IVA;Total\n'+a.map(o=>[o.id,fmt(o.date_order),o.amount_total-o.amount_tax,o.amount_tax,o.amount_total].join(';')).join('\n')]),'ventas.csv');return}
 if(op==='productos'){return workbookMenu064()}
 if(op==='productoslegacy'){return legacyWorkbook064()}
 if(['productos','compras'].includes(op)){
 display('Carga masiva de '+op,'<button id="tpl" class="row">Descargar plantilla Excel</button><p>IVA y margen en porcentaje. Fecha AAAA-MM-DD. Usa valores sin fórmulas. Cierra para cancelar.</p><input id="file" type="file" accept=".csv,.xlsx"><button class="print" data-a="validate:'+op+'">Validar</button><div id="preview"></div>')
 $('tpl').onclick=async()=>save(new Blob([Uint8Array.from(atob(await call('batch',[op])),x=>x.charCodeAt(0))]),op+'.xlsx')
 $('file').onchange=()=>{$('preview').innerHTML=''};return}
 if(op==='validate'){
 const file=$('file').files[0];if(!file)return
 let raw=await new Promise(r=>{let f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(file)})
 let a=await call('batch',[id,raw]),bad=a.filter(x=>x.errors.length),sum=f=>a.reduce((s,x)=>s+x[f],0),key=crypto.randomUUID()
 $('preview').innerHTML='<p>'+a.length+' filas · '+(a.length-bad.length)+' válidas · '+bad.length+' con errores · '+bad.filter(x=>x.errors.join().includes('Duplicado')).length+' duplicadas</p><p>'+sum('n')+' unidades · Neto '+money(sum('net'))+' · IVA '+money(sum('iva'))+' · Total '+money(sum('total'))+'</p>'+a.map(x=>'<p>'+x.row+' · '+esc(x.sku)+' · '+esc(x.name)+' · '+money(x.total)+' '+esc(x.errors.join(', '))+'</p>').join('')+(bad.length?'':'<button class="print" id="commit">Confirmar importación</button>')
 if(!bad.length)$('commit').onclick=async function(){if(!await AurisUI.confirm('¿Registrar este lote?'))return;this.disabled=true;try{await call('batch',[id,raw,true,key]);await sync();display('Importación registrada',a.length+' filas registradas')}catch(e){AurisUI.notice(e.message)}}}
}
function save(blob,name){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
function paper(){let s=$('printformat')||document.head.appendChild(document.createElement('style'));s.id='printformat';s.textContent='@media print{#panel:not([hidden]){width:'+ (localStorage.paper==='58mm'?'58mm':'80mm')+'!important}}'}
paper()
document.addEventListener('click',async e=>{
 let b=e.target.closest('[data-a]');if(!b)return
 e.preventDefault();if(lock)return;lock=true
 try{await run(b.dataset.a)}catch(err){AurisUI.notice(err.message)}finally{lock=false}
})


document.addEventListener('keydown',e=>{if(e.target.matches('[role=button][data-a]')&&['Enter',' '].includes(e.key))e.target.click()});async function reports(kind){
 let a=kind==='inventario'?catalog.map(p=>({fecha:p.created,sku:p.sku,producto:p.name,marca:p.brand,proveedor:p.supplier,familia:p.family,cantidad:p.stock,minimo:p.minimum,costo:p.cost,precio:p.price})):await call('report',[kind])
 display('Reporte · '+kind,'Desde<input type="date" id="desde">Hasta<input type="date" id="hasta">'+['sku','familia','marca','proveedor'].map(x=>'<input placeholder="'+x.toUpperCase()+'" id="r'+x+'">').join('')+'<button class="print" id="export">Exportar CSV</button><div id="result"></div>')
 let data
 function drawReport(){
 data=a.filter(x=>(!$('desde').value||day(date(x.fecha))>=$('desde').value)&&(!$('hasta').value||day(date(x.fecha))<=$('hasta').value)&&['sku','marca','familia','proveedor'].every(k=>String(x[k]).toLowerCase().includes($('r'+k).value.toLowerCase())))
 const total=k=>money(data.reduce((s,x)=>s+x[k],0))
 $('result').innerHTML=data.length?'<p>'+data.length+' líneas '+(['compras','ventas'].includes(kind)?' · Total '+total('total'):'')+(kind==='ventas'?' · Utilidad '+(data.every(x=>x.utilidad!=null)?total('utilidad'):'costo incompleto'):'')+'</p>'+data.map(x=>'<details><summary class="row">'+esc(x.sku)+' · '+esc(x.producto)+' × '+x.cantidad+'</summary>'+Object.entries(x).map(([k,v])=>esc(k)+' · '+esc(v??'Sin dato')).join('<br>')+'</details>').join(''):'NO HAY REPORTES DISPONIBLES PARA LOS FILTROS SELECCIONADOS'
 }
 content.querySelectorAll('input').forEach(x=>x.oninput=drawReport);drawReport()
 $('export').onclick=()=>{if(!data.length)return;let quote=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 save(new Blob(['\ufeff'+[Object.keys(data[0]),...data.map(x=>Object.values(x))].map(r=>r.map(quote).join(';')).join('\r\n')]),kind+'.csv')}
}

let board={pending:[],shifts:[]}
function tasks(){
 let a=meta.rows.filter(t=>t.kind==='venta'&&t.status==='Pendiente de pago').map(t=>btn('ticket:'+t.id,esc(t.number)+' · '+money(t.data.total)+' · '+(Date.now()<date(t.expiry)?'Reservado hasta '+fmt(t.expiry):'Revalidar stock')))
 for(let x of board.pending)a.push('<a class="row" href="'+esc(x.link)+'">'+esc(x.name)+'</a>')
 for(let p of active())if(!p.bar||!p.sku||p.brand==='SIN MARCA'||p.supplier==='SIN PROVEEDOR'||p.minimum==null)a.push(btn('detail:'+p.id,'Ficha incompleta · '+esc(p.sku||p.name)))
 if(queue().length)a.push(btn('localqueue','Envíos del dispositivo · '+queue().length))
 return a
}
const link=(path,label)=>'<a class="row" href="/odoo/'+path+'">'+label+' ›</a>'
async function operation(op,id){
 if(op==='pending')return display('Operaciones pendientes',tasks().join('')||empty)
 if(op==='business')return display('Gestión comercial',btn('tickets','Vouchers y reservas')+btn('turns','Caja y turnos')+btn('history','Historial de ventas')+btn('rotation','Rotación en 30 días')+btn('status','Estado del sistema')+(meta.cash?link('point-of-sale','Abrir, retirar fondos y cerrar caja')+link('pos-orders','Pedidos y devoluciones')+link('pos-sessions','Arqueos y sesiones'):'')+(meta.admin?link('sales','Cotizaciones y descuentos')+link('pricelists','Listas de precios')+link('customers','Clientes y crédito')+link('action-285','Condiciones de pago')+link('products','Productos y unidades de compra')+link('action-78','Unidades y conversiones')+link('action-187','Precios de proveedores')+link('action-397','Reposición')+link('receipts','Recepciones parciales')+link('users','Usuarios y permisos'):''))
 if(op==='turns')return display('Caja y turnos','<p>Estado · '+({opened:'Abierta',opening_control:'En apertura',closing_control:'En cierre'}[board.session]||'Cerrada')+'</p>'+board.shifts.map(r=>'<p>'+esc(r.name)+' · '+esc(r.user)+' · '+esc(r.start)+' UTC<br>Fondo '+money(r.opening)+(r.state==='closed'?' · Cierre '+money(r.closing)+' · Diferencia '+money(r.difference):' · En curso')+'</p>').join(''))
 if(op==='status'){
 display('Estado del sistema','<p id="localcheck">Comprobando servidor…</p><p id="external">Internet · comprobando acceso a Cloudflare…</p><p>Impresión · diálogo del dispositivo, sin detección automática de impresora física.</p>'+btn('printer','Impresión y PDF')+'<p>SII · sin integración activa</p>')
 try{board=await api('board');$('localcheck').textContent='Odoo y PostgreSQL disponibles · '+(/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)||location.hostname.endsWith('.local')?'Red local':'Acceso remoto')+' · Último respaldo verificado: '+(board.backup?fmt(board.backup):'sin registro')}catch{$('localcheck').textContent='Sin respuesta del servidor. Base de datos no verificable.'}
 let label='Internet · no se pudo verificar Cloudflare. La red local puede seguir operando.'
 try{await fetch('https://www.cloudflare.com/cdn-cgi/trace',{mode:'no-cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3500)});label='Internet · Cloudflare accesible desde este dispositivo'}catch{}
 if($('external'))$('external').textContent=label;return}
 if(op==='rotation'){
 const lines=await read('pos.order.line',[['order_id','in',sales.filter(s=>Date.now()-date(s.date_order)<2592000000).map(s=>s.id)]],['product_id','qty'])
 let sums={};for(let l of lines)sums[l.product_id[0]]=(sums[l.product_id[0]]||0)+l.qty
 display('Rotación · últimos 30 días',active().sort((a,b)=>(sums[a.id]||0)-(sums[b.id]||0)).map(p=>btn('detail:'+p.id,esc(p.name)+' · '+(sums[p.id]||0)+' '+esc(p.unit))).join('')||empty);return}
 if(op==='mixed'){
 const t=meta.rows.find(t=>t.id==id),[a,b]=meta.methods
 let n=Number(await AurisUI.prompt('Monto en '+a.name+' · Total '+money(t.data.total)))
 if(!(n>0&&n<t.data.total&&Number.isInteger(n)))return
 if(!await AurisUI.confirm(a.name+' '+money(n)+' + '+b.name+' '+money(t.data.total-n)+' ¿Pago recibido?'))return
 let r=await api('pay',{id,parts:[{method:a.id,amount:n},{method:b.id,amount:t.data.total-n}]});await sync();receipt(r)}
}

function legacyWorkbook064(){
 display('Carga masiva · formato anterior','<button id="tpl" class="row">Descargar plantilla anterior</button><input id="file" type="file" accept=".csv,.xlsx"><button class="print" data-a="validate:productos">Validar</button><div id="preview"></div>');
 $('tpl').onclick=async()=>save(new Blob([Uint8Array.from(atob(await call('batch',['productos'])),x=>x.charCodeAt(0))]),'productos.xlsx');$('file').onchange=()=>{$('preview').innerHTML=''};
}
function workbookMenu064(){
 if(!meta.admin)return AurisUI.notice('Solo administrador');
 display('Carga masiva · Excel AURIS','<button id="workbookDownload" class="print">Descargar plantilla Excel AURIS</button><p>SKU → categoría → proveedor → general. Importa productos nuevos con stock inicial. No reproduce Entradas ni Salidas.</p><input id="workbookFile" type="file" accept=".xlsx"><button id="workbookValidate" class="print">Validar libro</button><button data-a="productoslegacy" class="row">Formato anterior / CSV</button><div id="workbookPreview"></div>');
 const out=$('workbookPreview'),file=$('workbookFile'),validate=$('workbookValidate');
 $('workbookDownload').onclick=async()=>{try{const r=await api('workbook_import',{template:true});save(new Blob([Uint8Array.from(atob(r.raw),x=>x.charCodeAt(0))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'Plantilla_AURIS_Ferreteria.xlsx')}catch(e){AurisUI.notice(e.message)}};
 file.onchange=()=>{out.innerHTML=''};
 validate.onclick=async()=>{const f=file.files[0];if(!f)return;if(f.size>6000000)return AurisUI.notice('Archivo demasiado grande');validate.disabled=true;out.textContent='Validando…';
 try{const raw=await new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(f)});
 const r=await api('workbook_import',{raw});if(!out.isConnected||file.files[0]!==f)return;
 out.innerHTML='<p>'+r.count+' productos válidos · '+r.errors.length+' errores · General '+r.general+'% · IVA '+r.iva+'%</p>'+(r.warnings||[]).map(x=>'<p class="muted">'+esc(x)+'</p>').join('')+r.errors.map(x=>'<p class="error">'+esc(x.sheet+' · fila '+x.row+' · '+x.sku+' · '+x.error)+'</p>').join('')+r.rows.map(x=>'<div class="row"><span>'+esc(x.sku+' · '+x.name)+'<small>'+esc(x.source)+' '+x.margin+'% · Neto '+money(x.net)+' · IVA '+money(x.iva)+' · Stock '+x.n+' · Mínimo '+x.minimum+'</small></span><b>'+money(x.total)+'</b></div>').join('')+(!r.errors.length&&r.count?'<button id="workbookCommit" class="print">Confirmar importación</button>':'');
 const commit=$('workbookCommit'),key=crypto.randomUUID();if(commit)commit.onclick=async()=>{if(!await AurisUI.confirm('¿Registrar '+r.count+' productos nuevos y reglas de margen?'))return;commit.disabled=true;try{const result=await api('workbook_import',{raw,digest:r.digest,key,commit:true});await sync();display('Importación registrada','<p>'+esc(result.number)+' · '+result.count+' productos nuevos confirmados.</p>')}catch(e){AurisUI.notice(e.message);commit.disabled=false}};
 }catch(e){out.textContent=e.message||'Error de validación'}finally{validate.disabled=false}
 };
}

function payForm067(id){
 const t=meta.rows.find(t=>t.id===id);
 if(!meta.cash||!t||t.status!=='Pendiente de pago')return AurisUI.notice('Venta no disponible o caja no autorizada');
 const methods=meta.methods;
 display('Confirmar pago y cerrar venta','<h3>'+money(t.data.total)+'</h3><p>Verifica el abono bancario antes de confirmar. El stock físico solo se descuenta al cerrar la venta.</p>'+methods.map(m=>'<label>'+esc(m.bank?m.name+' / transferencia bancaria':m.name)+'<input id="p67m'+m.id+'" type="number" min="0" step="1" value="'+(m.cash?t.data.total:0)+'"></label>').join('')+(methods.some(m=>m.bank)?'<label>Tipo de pago bancario<select id="p67channel"><option value="">Seleccionar si usa Banco</option><option value="card">Tarjeta</option><option value="transfer">Transferencia bancaria</option></select></label><label>Referencia de transferencia<input id="p67reference" maxlength="120"></label>':'')+'<button id="p67save" class="print">Confirmar pago recibido y cerrar venta</button><div id="p67result" aria-live="polite"></div>');
 const b=$('p67save');let busy=false;
 b.onclick=async()=>{if(busy)return;
 const parts=methods.map(m=>({method:m.id,amount:Number($('p67m'+m.id).value)})).filter(p=>p.amount>0),bank=parts.some(p=>methods.find(m=>m.id===p.method)?.bank),channel=bank?$('p67channel').value:'cash',reference=channel==='transfer'?$('p67reference').value.trim().toUpperCase():'';
 if(!parts.length||parts.some(p=>!Number.isInteger(p.amount))||parts.reduce((a,p)=>a+p.amount,0)!==t.data.total||bank&&!['card','transfer'].includes(channel)||channel==='transfer'&&(reference.length<3||reference.length>120)){ $('p67result').textContent='Verifica montos, tipo de pago y referencia.';return}
 busy=true;b.disabled=true;
 try{if(!await AurisUI.confirm('¿Verificaste el pago recibido? Se cerrará la venta y se descontará el stock.'))return;let r=await api('pay',{id,parts,verification:{confirmed:true,channel,reference}});await sync();receipt(r)}catch(e){$('p67result').textContent=e.message}finally{busy=false;if(b.isConnected)b.disabled=false}
 };
}
