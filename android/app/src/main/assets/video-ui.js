/* AURIS 0.6.0 - interfaz de referencia, conserva SQLite y las operaciones previas. */
const appDay060=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
const toDay060=v=>{if(!v)return '';try{return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date(v.includes('T')?v:v.replace(' ','T')+'Z'))}catch{return ''}};
const appDraw060=draw;
draw=function(){appDraw060();let ok=db.uid&&!db.loggedOut&&unlocked,ts=ok?ticketList().filter(t=>['Pagado','Pagado local','Pago por sincronizar'].includes(t.status)&&toDay060(t.paymentDate||t.date)===appDay060()):[];$('total').textContent=ok?money(ts.reduce((s,t)=>s+t.total,0)):'—';$('daily-units').textContent=ok?ts.reduce((s,t)=>s+t.items.reduce((a,i)=>a+Number(i.qty||0),0),0):'—';$('pending-now').textContent='Pendientes: '+(ok?pending().length:'—')};
const nav060=document.querySelector('nav'),home060=nav060.querySelector('[data-page=inicio]');home060.setAttribute('aria-current','page');nav060.addEventListener('click',e=>{let b=e.target.closest('button,a');if(b){nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page')}});$('panel').addEventListener('close',()=>{nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));home060.setAttribute('aria-current','page')});
function skuActions060(p){return db.admin?'<div class="sku-actions"><button class="primary" onclick="skuHistory060('+p.id+',false)">Historial</button><button onclick="skuHistory060('+p.id+',true)">Estadísticas</button>'+(p.id>0?'<button onclick="productForm('+p.id+')">Editar producto</button>':'')+'<button class="danger" onclick="adjust('+p.id+')">Ajustar stock</button>'+(p.id>0?'<button class="danger" onclick="toggle060('+p.id+')">'+(p.active?'Desactivar':'Activar')+'</button>':'')+'</div>':''}
const detail060=detail;
detail=function(id){detail060(id);let p=project().find(x=>x.id===id);if(p&&db.uid&&!db.loggedOut&&unlocked)$('content').insertAdjacentHTML('beforeend',skuActions060(p))};
const catalog060=catalog;
catalog=function(mode='buscar',all=false){catalog060(mode,all);if(page!=='catalog'||!$('results')||!db.uid||db.loggedOut||!unlocked)return;let old=$('q').oninput;const render=()=>{old();if(mode!=='buscar')return;let q=val('q'),ps=all&&!q?project():findProducts(q);$('results').innerHTML=ps.map(p=>'<section class="sku-summary"><button class="row" onclick="detail('+p.id+')"><span>'+esc(p.sku)+' · '+esc(p.name)+'<small>Stock '+p.stock+' · Mín. '+(p.minimum??'—')+' · '+(p.active?'ACTIVO':'INACTIVO')+'</small></span><b>'+money(p.gross)+'</b></button>'+skuActions060(p)+'</section>').join('')||(q?'NO SE ENCONTRARON PRODUCTOS':'Escribe un SKU o descripción.')};$('q').oninput=render;render()};
async function toggle060(id){if(!access('admin'))return;let p=project().find(x=>x.id===id);if(!p||id<=0)return;if(await AurisUI.confirm((p.active?'¿Desactivar ':'¿Activar ')+p.sku+'?')){if(queue('edit_product',{id,version:p.version,sku:p.sku,bar:p.bar,name:p.name,family:p.family,brand:p.brand,supplier:p.supplier,cost:p.cost,price:p.price,active:!p.active}))catalog('buscar',true)}}
function skuHistory060(id,stats){if(!access('admin'))return;let p=project().find(x=>x.id===id);if(!p)return;let rs=(db.reports?.[stats?'ventas':'movimientos']||[]).filter(r=>r.sku===p.sku);if(!stats)for(let r of db.ops.filter(x=>live(x)&&x.d.kind==='adjust'&&x.d.data.sku===p.sku))rs.push({fecha:r.d.created,referencia:r.d.key,cantidad:r.d.data.count-r.d.data.before,motivo:r.d.data.reason,estado:'local'});show((stats?'Estadísticas':'Historial')+' del SKU '+p.sku,'<p>'+esc(p.name)+' · Stock '+p.stock+'</p><p>Última sincronización: '+esc(db.last||'Sin descargar')+'</p>'+(stats?'<p>Unidades vendidas netas en datos sincronizados: '+rs.reduce((s,r)=>s+Number(r.cantidad||0),0)+' · Total '+money(rs.reduce((s,r)=>s+Number(r.total||0),0))+'</p>':'')+rs.slice(0,200).map(r=>'<div class="audit-row"><b>'+esc(r.referencia||'Movimiento')+'</b><small>'+esc(r.fecha)+' · '+esc(r.cantidad)+' unidades · '+esc(r.motivo||r.estado||'')+'</small></div>').join('')+(rs.length?'':'<p>Sin registros disponibles.</p>')+btn('Volver a ficha','detail('+id+')'))}
const shop060=shop;
shop=function(){shop060();if(page!=='shop'||!$('q')||!unlocked)return;let ps=products().filter(p=>p.minimum!=null&&p.stock<=p.minimum).slice(0,5);if(ps.length){let x=document.createElement('div');x.className='sale-alert';x.textContent='ATENCIÓN: productos que requieren reposición · '+ps.map(p=>p.sku+' ('+p.stock+'/'+p.minimum+')').join(' · ');$('content').prepend(x)}$('content').insertAdjacentHTML('beforeend',btn('Productos pendientes de entrega','deliveries060()'))};
const list060=list;
list=function(){list060();if(!Object.keys(cart).length||!$('basket'))return;let items=Object.values(cart);$('basket').innerHTML=items.map(i=>'<div class="row cardline"><span>'+esc(i.sku)+' · '+esc(i.name)+'<small>'+money(i.gross)+' / unidad</small></span><div class="sku-actions"><button onclick="add('+i.id+',-1)">−</button><b>'+i.qty+'</b><button onclick="add('+i.id+',1)">+</button><button class="danger" onclick="remove060('+i.id+')">Eliminar</button></div><b>'+money(i.line_total??i.gross*i.qty)+'</b></div>').join('')+'<div class="sale-total"><div><span>Neto</span><b>'+money(net(items))+'</b></div><div><span>IVA</span><b>'+money(total(items)-net(items))+'</b></div><div><span>Total</span><b>'+money(total(items))+'</b></div></div>'+btn('Eliminar venta','clear060()')+btn('Generar voucher interno · '+money(total(items)),'issue()','orange')};
function remove060(id){delete cart[id];list()}
async function clear060(){if(await AurisUI.confirm('¿Eliminar carrito sin emitir voucher?')){cart={};list()}}
function deliveries060(){if(!access())return;let ts=ticketList().filter(t=>['Pagado','Pagado local','Pago por sincronizar'].includes(t.status)&&!t.delivery);show('Productos pendientes de entrega','<p>Vouchers pagados sin entrega confirmada. Los cobros locales deben sincronizarse.</p>'+ts.map(t=>'<div class="delivery-card"><b>'+esc(t.ref||'Voucher local')+'</b><small>'+esc(t.by)+' · '+esc(format(t.date))+'</small>'+t.items.map(i=>'<p>'+esc(i.sku)+' · '+esc(i.name)+' × '+i.qty+' · Entregadas '+(t.deliveryLines?.[i.id]||0)+'</p>').join('')+btn('Abrir voucher',"receipt('"+t.key+"')")+(db.cash?btn('Registrar entrega',"deliveryForm060('"+t.key+"')"):'')+'</div>').join('')+(ts.length?'':'<p>No hay entregas pendientes.</p>')+'<p>Registra cantidades parciales o completas; se conserva el saldo pendiente.</p>')}

const product060=productForm;
productForm=function(id=0){product060(id);if(!$('psku')||!db.admin||!unlocked)return;let p=project().find(x=>x.id===id);
 if(id&&p){let k=p.net>0?p.gross/p.net:0,q=p.net>0?p.price/p.net:0;$('pprice').closest('label').insertAdjacentHTML('afterend','<div class="inline-fields">'+field('pnet060','Precio neto',p.net,'number','min="0" step="any"')+field('pgross060','Precio con impuestos',p.gross,'number','min="0" step="any"')+'</div>');if(k&&q){const update=n=>{if(Number.isFinite(n)&&n>=0){$('pnet060').value=n.toFixed(2);$('pgross060').value=(n*k).toFixed(2);$('pprice').value=(n*q).toFixed(2)}};$('pnet060').onchange=()=>update(num('pnet060'));$('pgross060').onchange=()=>update(num('pgross060')/k);$('pprice').onchange=()=>update(num('pprice')/q)}else{$('pnet060').readOnly=$('pgross060').readOnly=true}}
 else if(!id){$('psale').closest('label').insertAdjacentHTML('afterend','<div class="inline-fields">'+field('pnet060','Precio neto','','number','min="0" step="any"')+field('pgross060','Precio con IVA','','number','min="0" step="any"')+'</div><div id="pFiscal" aria-live="polite"></div><p id="min060"></p>');const update=()=>{let c=num('pcost'),m=val('pmargin')===''?NaN:num('pmargin'),t=num('psale');if([c,m,t].every(Number.isFinite)&&c>=0&&m>=0){$('pnet060').value=(c*(1+m/100)).toFixed(2);$('pgross060').value=(c*(1+m/100)*(1+t/100)).toFixed(2)}else{$('pnet060').value=$('pgross060').value=''}$('pFiscal').innerHTML=fiscalPreview063(c,m,t,num('ptax'));$('min060').textContent='Punto de reorden inicial: 20% del stock inicial; objetivo 100%.'};['pcost','pmargin','psale','ptax','pqty'].forEach(x=>$(x).oninput=update);let calc=from=>{let c=num('pcost'),n=num(from);if(from==='pgross060')n/=1+num('psale')/100;if(c>0&&n>=c){$('pmargin').value=((n/c-1)*100).toFixed(6);update()}};$('pnet060').onchange=()=>calc('pnet060');$('pgross060').onchange=()=>calc('pgross060');update()}
};
function management060(){if(!access('admin'))return;show('GESTIÓN · Inventario y mercaderías','<p>Movimientos asociados al usuario autorizado, con motivo y trazabilidad en Odoo.</p><div class="choices">'+btn('Ingresar / modificar SKU',"catalog('buscar',true)")+btn('Ingresar ventas','shop()')+btn('Agregar mercadería','purchaseForm()')+btn('Revisar stock negativo',"inventory('negative')")+btn('Devoluciones a proveedor','returns060()')+btn('Recepciones','receipts()')+'</div>'+btn('Ajustes de inventario por SKU','inventory()')+btn('Auditoría reciente','audit060()'))}
function returns060(){if(!access('admin'))return;show('Guías de despacho · Devolución a proveedor','<p>Abre en Odoo la recepción original, selecciona devolución, cantidades y motivo. Adjunta fotografías en la transferencia y valida una sola vez.</p><p>Se requiere conexión; no se registra una salida ficticia offline.</p>'+btn('Abrir Odoo · Inventario','Caja.online()','orange')+'<p>Documento interno sin validez tributaria SII.</p>')}
function users060(){if(!access('admin'))return;show('Usuarios y permisos','<p>La gestión de cuentas, roles y contraseñas se realiza en Odoo. Se requiere conexión.</p>'+btn('Abrir administración de Odoo','Caja.online()','orange'))}
function audit060(){if(!access('admin'))return;show('Auditoría reciente','<p>Operaciones conservadas en esta caja. Última sincronización '+esc(db.last||'Sin descargar')+'</p>'+all().slice().sort((a,b)=>byDate(b,a)).slice(0,100).map(r=>'<div class="audit-row"><b>'+esc(r.d.kind||'Voucher')+'</b><small>'+esc(r.d.created)+' · '+esc(r.ref||r.d.key)+' · '+esc(r.error||r.status||'Pendiente')+'</small></div>').join('')+btn('Reportes centrales sincronizados','reports()'))}
draw();

function deliveryForm060(key){
 if(!access('cash'))return;let t=ticketByKey(key);if(!t||!['Pagado','Pagado local','Pago por sincronizar'].includes(t.status)||t.delivery)return AurisUI.notice('Voucher no disponible para entrega');
 if(t.items.some(x=>x.id<=0))return AurisUI.notice('Sincroniza primero los SKU nuevos de este voucher.');
 const ls=t.items.map(x=>({...x,left:Math.max(0,Number(x.qty)-Number(t.deliveryLines?.[x.id]||0))})).filter(x=>x.left>0);
 show('Entrega · '+esc(t.ref||'Voucher local'),'<p>Indica cantidades físicas a entregar ahora. No vuelve a descontar stock.</p>'+ls.map(x=>field('dl'+x.id,esc(x.sku+' · '+x.name+' · Pendiente '+x.left),0,'number','min="0" max="'+x.left+'" step="any"')).join('')+btn('Confirmar entrega parcial o completa',"deliveryCommit060('"+key+"')",'orange'));
}
async function deliveryCommit060(key){if(!access('cash'))return;let t=ticketByKey(key);if(!t||t.delivery)return;let ls=t.items.map(x=>({...x,left:Math.max(0,Number(x.qty)-Number(t.deliveryLines?.[x.id]||0))})).filter(x=>x.left>0);if(!ls.length||ls.some(x=>!$('dl'+x.id)))return AurisUI.notice('El voucher cambió; vuelve a abrir la entrega.');let lines=ls.map(x=>({id:x.id,qty:num('dl'+x.id)}));if(lines.some((x,i)=>!Number.isFinite(x.qty)||x.qty<0||x.qty>ls[i].left)||!lines.some(x=>x.qty>0))return AurisUI.notice('Cantidad inválida o superior al pendiente');if(await AurisUI.confirm('¿Registrar cantidades entregadas?')&&queue('deliver_partial',{ticket:key,lines:lines.filter(x=>x.qty>0)}))deliveries060()}
const receipt060=receipt;
receipt=function(key){receipt060(key);const t=ticketByKey(key);if(page==='receipt'&&db.cash&&unlocked&&t&&!t.delivery&&['Pagado','Pagado local','Pago por sincronizar'].includes(t.status))$('content').insertAdjacentHTML('beforeend',btn('Registrar entrega parcial',"deliveryForm060('"+key+"')"))};

let returnPhotos060=[];
window.photoReply060=raw=>{if(!$('retPhotoCount')||returnPhotos060.length>=3)return;returnPhotos060.push(raw);$('retPhotoCount').textContent=returnPhotos060.length+' / 3 fotografías seleccionadas'};
function returnCard060(r){return '<div class="delivery-card"><b>'+esc(r.number)+' · '+esc(r.picking)+'</b><small>'+esc(r.supplier)+' · RUT '+esc(r.vat)+' · '+esc(r.sku)+' · '+esc(r.quantity)+' '+esc(r.unit)+'</small><p>'+esc(r.reason)+' · '+esc(r.state)+'</p>'+btn('Abrir transferencia en Odoo',"Caja.openAdmin('receipts/"+Number(r.picking_id)+"')")+'</div>'}
returns060=async function(){
 if(!access('admin'))return;if(manualOffline())return AurisUI.notice('La devolución requiere conexión al servidor Odoo.');
 show('Guías de despacho · Devolución a proveedor','<p>Consultando recepciones y guías…</p>');
 try{let [picks,history]=await Promise.all([api('return_candidates'),api('return_history')]);if(!Array.isArray(picks)||!Array.isArray(history))throw Error('No se pudo consultar Odoo');returnPhotos060=[];
 show('Guías de despacho · Devolución a proveedor','<p>Elige una recepción original. El retorno descuenta inventario al validar la transferencia en Odoo.</p>'+sel('retPick','Recepción original',picks.map(p=>({id:p.id,name:p.name+' · '+p.supplier})))+'<p id="retPartner"></p><label class="field">SKU<select id="retMove"></select></label>'+field('retQty','Cantidad a devolver',1,'number','min="0" step="any"')+sel('retReason','Motivo',['Deteriorado','Roto','Filtrado','Faltante','Vencido','Otro'])+field('retNote','Observaciones')+'<p id="retMax"></p><p id="retPhotoCount">0 / 3 fotografías seleccionadas</p>'+btn('Elegir fotografía (máx. 650 KB)','Caja.pickPhoto()')+btn('Quitar fotografías','clearPhotos060()')+'<button id="retSave" class="act orange">Generar guía interna</button><h3>Guías anteriores</h3>'+field('retFind','Guía, proveedor o SKU')+'<div id="retHistory"></div>');
 function max(){let p=picks.find(x=>x.id===+val('retPick')),l=p?.lines.find(x=>x.id===+val('retMove'));$('retMax').textContent=l?'Máximo pendiente: '+l.qty+' '+l.unit:'Sin recepciones disponibles';$('retQty').max=l?.qty||0;$('retSave').disabled=!l}
 function pick(){let p=picks.find(x=>x.id===+val('retPick'));$('retPartner').textContent=p?p.supplier+' · RUT '+p.vat:'';$('retMove').innerHTML=(p?.lines||[]).map(x=>'<option value="'+x.id+'">'+esc(x.sku+' · '+x.name)+'</option>').join('');max()}
 function render(){let q=val('retFind').toLowerCase();$('retHistory').innerHTML=history.filter(x=>[x.number,x.picking,x.supplier,x.sku].join(' ').toLowerCase().includes(q)).map(returnCard060).join('')||'<p>Sin guías registradas.</p>'}
 $('retPick').onchange=pick;$('retMove').onchange=max;$('retFind').oninput=render;pick();render();
 let event=null;
 $('retSave').onclick=async()=>{let b=$('retSave');if(!access('admin')||manualOffline())return;b.disabled=true;try{if(!event){let p=picks.find(x=>x.id===+val('retPick')),l=p?.lines.find(x=>x.id===+val('retMove')),n=num('retQty');if(!l||!Number.isFinite(n)||n<=0||n>l.qty)throw Error('Cantidad inválida o superior al pendiente');if(!await AurisUI.confirm('¿Crear transferencia de devolución? El stock cambiará al validar en Odoo.'))return;event={uid:uid(),key:uuid(),picking:p.id,move:l.id,qty:n,reason:val('retReason'),note:val('retNote'),photos:[...returnPhotos060]};['retPick','retMove','retQty','retReason','retNote'].forEach(x=>$(x).disabled=true)}let r=await api('supplier_return',event);if(!r?.number)throw Error(r?.error||'Sin confirmación del servidor');returnPhotos060=[];show('Guía interna '+esc(r.number),'<div id="slip">'+returnCard060(r)+'<p>Recepción original '+esc(r.original)+' · Fotografías '+esc(r.photos)+'</p><p>Sin validez tributaria SII. Validar transferencia en Odoo tras verificar despacho físico.</p></div>'+btn('Imprimir guía interna','Caja.print()')+btn('Volver a guías','returns060()'))}catch(e){AurisUI.notice(e.message||'Sin confirmación, reintenta la misma operación')}finally{if(b.isConnected)b.disabled=false}};
 }catch(e){AurisUI.notice(e.message||'Odoo no disponible')}
};
function clearPhotos060(){returnPhotos060=[];if($('retPhotoCount'))$('retPhotoCount').textContent='0 / 3 fotografías seleccionadas'}
users060=function(){if(!access('admin'))return;show('Usuarios y permisos','<p>Crea o edita usuarios en Odoo. Vendedor–Cajero: usuario interno y Punto de venta: Administrador. Administrador de AURIS: rol Administrador del sistema. No asignes otros privilegios administrativos al operador. Se requiere conexión.</p>'+btn('Abrir usuarios de Odoo',"Caja.openAdmin('users')",'orange'))};

/* Lectura de SKU desde el catálogo, sin modificar el carrito. */
const catalogCamera060=catalog;
catalog=function(mode='buscar',all=false){catalogCamera060(mode,all);if(page!=='catalog'||!$('q')||!unlocked)return;$('q').insertAdjacentHTML('afterend','<div class="sku-actions"><button onclick="catalogScan060()">Leer código</button><button onclick="catalogPause060()">Pausar cámara</button></div><div id="catalogVideo060"></div>')};
function catalogPause060(){stop();if($('catalogVideo060'))$('catalogVideo060').innerHTML=''}
function catalogScan060(){catalogPause060();let box=$('catalogVideo060');if(!box)return;box.innerHTML='<video id="catalogCam060" muted playsinline></video>';try{reader=new ZXing.BrowserMultiFormatReader();reader.decodeFromVideoDevice(null,$('catalogCam060'),r=>{if(r&&reader&&page==='catalog'&&$('q')){let code=r.getText();catalogPause060();$('q').value=code;$('q').oninput()}}).catch(()=>{if($('catalogVideo060'))$('catalogVideo060').textContent='Cámara no disponible; utiliza búsqueda manual.'})}catch(e){AurisUI.notice('Cámara no disponible')}}



/* Vista Buscar: layout integrado y selección única. */
const searchPanel=document.getElementById('panel'),searchHome=document.querySelector('main'),searchTop=searchHome.querySelector('.top'),searchAnchor=document.createComment('auris-search-top');
searchTop.before(searchAnchor);
function searchLayout(active){
 if(active){searchPanel.insertBefore(searchTop,document.getElementById('content'));searchPanel.classList.add('catalog-reference');}
 else{searchAnchor.after(searchTop);searchPanel.classList.remove('catalog-reference');}
}
searchPanel.addEventListener('close',()=>searchLayout(false));
const searchHTML=(admin)=>'<section class="card catalog-card"><h2>Productos y catálogo</h2><div class="catalog-searchline"><input id="q" type="search" aria-label="Buscar producto" placeholder="SKU, código o descripción"><button type="button" id="catalogRead">📷 Leer</button></div><div id="catalogCameraSlot"></div><p class="catalog-hint">Máximo 5 coincidencias. Selecciona un SKU para consultar sus movimientos.</p><div id="catalogMatches"></div><div id="catalogSelected" hidden></div></section>'+(admin?'<section class="card catalog-card catalog-create"><h2>Crear producto / familia</h2><div id="catalogCreate"></div></section>':'');

function fiscalCard063(p,admin){
 const valid=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v)),fmt=v=>valid(v)?money(v):'Sin dato',pct=v=>valid(v)?Number(v).toLocaleString('es-CL',{maximumFractionDigits:2})+' %':'No aplica';
 const line=(k,v)=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>';
 const net=p.net,gross=p.gross,tax=p.tax;
 let html='<div class="fiscal-card"><div class="fiscal-heading"><span>Precio de venta final</span><strong>'+fmt(gross)+'</strong></div><div class="fiscal-grid">'+line('Precio neto',fmt(net))+line('IVA / impuestos',fmt(tax))+line('Impuesto de venta',(p.sale_tax_labels||[]).join(', ')||(p.sale_tax_configured===false?'Sin configurar':'No informado'))+line('Mínimo (20%)',p.minimum==null?'Sin configurar':String(p.minimum))+line('Objetivo (100%)',p.target==null?'Sin configurar':String(p.target))+line('Reponer al 100%',String(p.reorder_qty??0))+'</div>';
 if(admin){
  const cost=p.cost,profit=valid(cost)&&valid(net)?Number(net)-Number(cost):null;
  const margin=valid(profit)&&Number(net)>0?100*profit/Number(net):null,markup=valid(profit)&&Number(cost)>0?100*profit/Number(cost):null;
  html+='<div class="fiscal-grid fiscal-admin">'+line('Costo neto',fmt(cost))+line('IVA compra',fmt(p.purchase_tax))+line('Costo con impuestos',fmt(p.purchase_gross))+line('Utilidad bruta unitaria',fmt(profit))+line('Margen sobre venta',pct(margin))+line('Recargo sobre costo',pct(markup))+'</div>';
  if(p.sale_tax_configured===false||p.purchase_tax_configured===false){html+='<p class="fiscal-warning">Impuestos pendientes de configurar en Odoo. Los importes actuales no se han modificado.'+(valid(p.simulated_sale_gross)?' Simulación, si el precio actual es neto y se aplica '+pct(p.simulated_sale_rate)+': IVA '+fmt(p.simulated_sale_tax)+', final '+fmt(p.simulated_sale_gross)+'.':'')+'</p>'}
 }
 return html+'</div>';
}
function fiscalPreview063(cost,markup,sale,purchase){
 if(![cost,markup,sale,purchase].every(Number.isFinite)||cost<0||markup<0||sale<0||purchase<0)return '';
 const net=cost*(1+markup/100),tax=net*sale/100,profit=net-cost;
 const pct=v=>v.toLocaleString('es-CL',{maximumFractionDigits:2})+' %';
 return '<div class="fiscal-grid"><div><span>IVA compra</span><b>'+money(cost*purchase/100)+'</b></div><div><span>Costo con IVA</span><b>'+money(cost*(1+purchase/100))+'</b></div><div><span>IVA venta</span><b>'+money(tax)+'</b></div><div><span>Utilidad bruta unitaria</span><b>'+money(profit)+'</b></div><div><span>Margen sobre venta</span><b>'+(net?pct(100*profit/net):'No aplica')+'</b></div><div><span>Recargo sobre costo</span><b>'+pct(markup)+'</b></div></div>';
}

function wireCatalog(getProducts,actions,admin,unit,price){
 let selected=null;
 const input=$('q'),hits=$('catalogMatches'),box=$('catalogSelected');
 const render=()=>{const q=input.value.trim(),ps=getProducts(q).slice(0,5);if(!ps.some(p=>p.id===selected))selected=null;
 hits.innerHTML=ps.map(p=>'<button type="button" class="row catalog-match" data-sku-id="'+Number(p.id)+'" aria-pressed="'+(p.id===selected)+'"><span>'+esc([p.sku,p.name].filter(Boolean).join(' · '))+'<small>'+money(price(p))+' · '+esc(p.family||'General')+' · '+(p.active===false?'INACTIVO':'ACTIVO')+'</small></span><b>'+esc(p.stock)+' '+esc(unit(p))+'</b></button>').join('')||(q?'<p class="catalog-hint">No se encontraron productos.</p>':'');
 const p=ps.find(p=>p.id===selected);box.hidden=!p;box.innerHTML=p?'<div class="sku-summary catalog-selected"><div><strong>'+esc([p.sku,p.name].filter(Boolean).join(' · '))+'</strong><small>Stock físico: '+esc(p.stock)+' · '+(p.active===false?'INACTIVO':'ACTIVO')+'</small></div>'+ (admin?actions(p):'')+'</div>'+fiscalCard063(p,admin):'';
 };
 hits.onclick=e=>{const row=e.target.closest('[data-sku-id]');if(row){selected=Number(row.dataset.skuId);render()}};
 input.oninput=()=>{selected=null;render()};render();return render;
}

const catalogShow=show;
show=function(t,h,id=''){searchLayout(false);return catalogShow(t,h,id)};
const legacyCatalog=catalog;
catalog=function(mode='buscar',all=false){
 if(mode!=='buscar')return legacyCatalog(mode,all);if(!access())return;
 show('Productos y catálogo',searchHTML(!!db.admin),'catalog');searchLayout(true);
 nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));nav060.querySelector('[data-a=buscar]').setAttribute('aria-current','page');
 $('catalogCameraSlot').innerHTML='<div id="catalogVideo060"></div>';
 wireCatalog(q=>all&&!q?(db.admin?project():products()):findProducts(q,db.admin?project():products()),skuActions060,!!db.admin,p=>p.unit||'un.',p=>p.gross);
 $('catalogRead').onclick=()=>{if(reader)catalogPause060();else catalogScan060()};
 if(db.admin){const mount=$('catalogCreate'),original=show;try{show=(t,h)=>{mount.innerHTML=h};productForm(0)}finally{show=original}mount.insertAdjacentHTML('beforeend',btn('Carga masiva',"batchForm('productos')"));}
};

document.querySelector('.admin-fold')?.addEventListener('click',e=>{if(e.target.closest('button,a'))e.currentTarget.open=false});

function editMarkup066(p,s){
 const attr=v=>esc(v??'').replaceAll('"','&quot;').replaceAll("'",'&#39;');
 const inp=(id,label,value,type='text')=>'<label>'+esc(label)+'<input id="f66'+id+'" type="'+type+'" value="'+attr(value)+'" '+(type==='number'?'step="any" min="0"':'')+'></label>';
 const select=(id,label,options,value)=>'<label>'+esc(label)+'<select id="f66'+id+'">'+options.map(x=>'<option value="'+attr(x.id)+'" '+(String(x.id)===String(value)?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>';
 const families=[...new Set([p.family,...(s.families||[])])].filter(Boolean).map(x=>({id:x,name:x}));
 return '<section class="edit066"><h2>Identificación</h2><div class="inline-fields">'+inp('sku','SKU',p.sku)+inp('bar','Código de barras',p.bar)+inp('name','Nombre del producto',p.name)+inp('description','Descripción de venta',p.description)+select('family','Categoría',families,p.family)+inp('brand','Marca',p.brand)+select('supplier','Proveedor',[{id:0,name:'Sin proveedor'},...(s.suppliers||[])],p.supplier_id||0)+select('unit','Unidad de medida',s.units||[],p.unit_id)+inp('location','Ubicación / referencia',p.location_note)+select('active','Estado',[{id:1,name:'Activo'},{id:0,name:'Inactivo'}],p.active?1:0)+'</div><h2>Precios y márgenes</h2><div class="inline-fields">'+inp('cost','Costo neto',p.cost,'number')+inp('markup','Recargo sobre costo (%)',p.markup_pct??0,'number')+inp('margin','Margen sobre venta (%)',p.margin_pct??0,'number')+inp('net','Precio neto',p.net,'number')+inp('gross','Precio final con IVA',p.gross,'number')+'</div><div class="fiscal-card" id="f66calc"></div><p>IVA de compra y venta: <b>19% obligatorio</b>. El IVA y la utilidad se calculan automáticamente.</p><h2>Inventario</h2><div class="inline-fields">'+inp('count','Stock físico',p.stock,'number')+inp('minimum','Punto de reorden',p.minimum??2,'number')+inp('reason','Motivo (obligatorio si cambia stock)','')+'</div><h2>Fotografía</h2><p id="f66photoStatus">'+(p.has_photo?'Fotografía registrada':'Sin fotografía')+'</p><div id="f66photoSlot"></div><label><input type="checkbox" id="f66remove"> Eliminar fotografía existente</label><button type="button" id="f66save" class="print">Guardar todos los cambios</button><button type="button" id="f66cancel" class="row">Volver a búsqueda</button><div id="f66result" aria-live="polite"></div></section>';
}
function wireEdit066(p,s,commit,back,photoControl){
 const el=k=>$('f66'+k),value=k=>el(k).value.trim(),num=k=>value(k)===''?NaN:Number(value(k));
 let price=Number(p.price),photo='',busy=false,key=crypto.randomUUID(),valid=true;const created=new Date().toISOString();
 const round=n=>Math.round((n+Number.EPSILON)*100)/100,cl=n=>Math.round(n+1e-8);
 const calc=source=>{
  const c=num('cost');let n=price/(p.tax_included?1.19:1);
  if(source==='net')n=num('net');if(source==='gross')n=num('gross')/1.19;
  if(source==='markup')n=c*(1+num('markup')/100);
  if(source==='margin'){const m=num('margin');n=m<100?c/(1-m/100):NaN}
  if(!Number.isFinite(n)||n<0||!Number.isFinite(c)||c<0){el('calc').textContent='Revise los importes y el margen.';valid=false;return}
  valid=true;if(source!=='cost'&&source!=='init')price=round(n*(p.tax_included?1.19:1));
  n=price/(p.tax_included?1.19:1);const net=cl(n),gross=cl(price*(p.tax_included?1:1.19)),profit=net-c;
  el('net').value=net;el('gross').value=gross;el('markup').value=c?round(100*profit/c):0;el('margin').value=net?round(100*profit/net):0;
  el('calc').innerHTML='<b>IVA venta: '+money(gross-net)+'</b> · IVA compra: '+money(cl(c*.19))+'<br>Utilidad bruta unitaria: '+money(profit)+' · Margen real: '+(net?round(100*profit/net):0)+' %';
 };
 for(const k of ['cost','net','gross','markup','margin']){el(k).onchange=()=>calc(k);if(k==='markup'||k==='margin')el(k).removeAttribute('min')}
 calc('init');
 photoControl(el('photoSlot'),raw=>{photo=raw;el('remove').checked=false;el('photoStatus').textContent='Nueva fotografía seleccionada'});
 el('cancel').onclick=back;
 el('save').onclick=async()=>{
  if(busy)return;
  const data={id:p.id,version:p.version,sku:value('sku'),bar:value('bar'),name:value('name'),description:value('description'),family:value('family'),brand:value('brand'),supplier_id:Number(value('supplier')),supplier:el('supplier').selectedOptions[0]?.textContent||'SIN PROVEEDOR',unit_id:Number(value('unit')),unit:el('unit').selectedOptions[0]?.textContent||'',location_note:value('location'),active:value('active')==='1',cost:num('cost'),price,tax_included:!!p.tax_included,count:num('count'),before:p.stock,minimum:num('minimum'),minimum_before:p.minimum??null,reason:value('reason'),photo,remove_photo:el('remove').checked};
  if(!valid||!data.sku||!data.bar||!data.name||!data.family||!data.brand||!data.unit_id||![data.cost,price,data.count,data.minimum].every(n=>Number.isFinite(n)&&n>=0)||data.count!==data.before&&!data.reason){el('result').textContent='Complete los campos obligatorios y el motivo del ajuste.';return}
  if(!await AurisUI.confirm('¿Guardar la ficha completa?'))return;busy=true;el('save').disabled=true;
  try{await commit(data,key,created);back(data.sku,p.id)}catch(e){el('result').textContent=e.message}finally{busy=false;if(el('save'))el('save').disabled=false}
 };
}

function backEdit066(sku,id){catalog('buscar');if(sku&&$('q')){$('q').value=sku;$('q').oninput();document.querySelector('[data-sku-id="'+id+'"]')?.click()}}
const create066=productForm;
productForm=function(id=0){
 if(!id)return create066(id);
 if(!access('admin'))return;
 const p=project().find(x=>x.id===id);if(!p)return;
 if(!p.version||!p.unit_id||!p.sale_tax_configured)return AurisUI.notice('Sincronice el catálogo actualizado antes de editar.');
 if(pending().some(r=>['edit_product','edit_product_full'].includes(r.d.kind)&&r.d.data.id===id))return AurisUI.notice('Ya hay una edición pendiente de sincronizar para este SKU.');
 show('Editar producto · '+p.sku,editMarkup066(p,db),'edit066');
 wireEdit066(p,db,async data=>{if(!queue('edit_product_full',data))throw Error('No se guardaron los cambios.');},backEdit066,(mount,done)=>{mount.innerHTML=btn('Seleccionar fotografía','Caja.pickPhoto()');window.editPhoto066=done});
};
const returnPhoto066=window.photoReply060;
window.photoReply060=raw=>{if(page==='edit066'&&$('f66photoStatus')&&window.editPhoto066)window.editPhoto066(raw);else returnPhoto066(raw)};
