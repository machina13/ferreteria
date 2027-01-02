/* AURIS 0.6.0: UI y operaciones sobre las API existentes. */
const webDay060=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
const refresh060=refresh;
refresh=async function(){
 await refresh060();const today=sales.filter(t=>day(date(t.date_order))===webDay060());
 $('total').textContent=money(today.reduce((s,t)=>s+Number(t.amount_total||0),0));$('pending-now').textContent='Pendientes: '+tasks().length;
 try{const ls=today.length?await read('pos.order.line',[['order_id','in',today.map(t=>t.id)]],['qty']):[];$('daily-units').textContent=qty(ls.reduce((s,l)=>s+Number(l.qty||0),0))}catch{$('daily-units').textContent='—'}
};
const nav060=document.querySelector('nav'),home060=nav060.querySelector('[data-page=inicio]');home060.setAttribute('aria-current','page');
nav060.addEventListener('click',e=>{let b=e.target.closest('button,a');if(b){nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page')}});
panel.addEventListener('close',()=>{nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));home060.setAttribute('aria-current','page')});
const sb060=(op,id,label,style='')=>'<button class="'+style+'" data-a="'+op+':'+Number(id)+'">'+label+'</button>';
function skuActions060(p){return meta.admin?'<div class="sku-actions">'+sb060('skuhistory',p.id,'Historial','primary')+sb060('skustats',p.id,'Estadísticas')+sb060('skuedit',p.id,'Editar producto')+sb060('adjust',p.id,'Ajustar stock','danger')+sb060('skutoggle',p.id,p.active?'Desactivar':'Activar','danger')+'</div>':''}
const rows060=rows;
rows=function(ps,kind='detail'){if(kind!=='detail')return rows060(ps,kind);return ps.map(p=>'<section class="sku-summary"><button class="row" data-a="detail:'+Number(p.id)+'"><span>'+esc(p.sku)+' · '+esc(p.name)+'<small>'+esc(p.brand)+' · '+esc(p.supplier)+'<br>Stock '+qty(p.stock)+' · Mín. '+(p.minimum??'—')+' · '+(p.active?'ACTIVO':'INACTIVO')+'</small></span><b>'+money(p.gross??p.price)+'</b></button>'+skuActions060(p)+'</section>').join('')||empty};
const draw060=draw;
draw=function(){draw060();if(!$('basket')||!Object.keys(basket).length)return;const b=document.createElement('button');b.className='row';b.dataset.a='clearcart';b.textContent='Eliminar venta';$('basket').prepend(b);const p=document.createElement('p');p.textContent='Importes definitivos de neto, IVA y total calculados por Odoo en el voucher.';$('basket').append(p)};
const sell060=sell;
sell=async function(){await sell060();const ps=catalog.filter(low).slice(0,5);if(ps.length){const x=document.createElement('div');x.className='sale-alert';x.textContent='ATENCIÓN: productos que requieren reposición · '+ps.map(p=>p.sku+' ('+p.stock+'/'+p.minimum+')').join(' · ');content.prepend(x)}const b=document.createElement('button');b.className='print';b.dataset.a='deliveries';b.textContent='Productos pendientes de entrega';content.append(b)};
function admin060(){if(!meta.admin){AurisUI.notice('Solo administrador autorizado en Odoo');return false}return true}
const apply060=(kind,data)=>api('mobile_apply',{uid,key:crypto.randomUUID(),created:new Date().toISOString(),kind,data});
const attrs060=v=>esc(v??'').replaceAll("'",'&#39;');
function f060(id,label,v='',type='text'){return '<label>'+label+'<input id="'+id+'" type="'+type+'" value="'+attrs060(v)+'" '+(type==='number'?'min="0" step="any"':'')+'></label>'}
function sel060(id,label,vs,v=''){return '<label>'+label+'<select id="'+id+'">'+vs.map(x=>'<option value="'+attrs060(x)+'" '+(String(x)===String(v)?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>'}
const v060=id=>$(id).value.trim(),n060=id=>v060(id)===''?NaN:Number(v060(id));
async function edit060(id){
 if(!admin060())return;const s=await api('mobile_snapshot'),p=s.products.find(x=>x.id===id);if(!p)return;
 display('Editar producto '+p.sku,'<div class="inline-fields">'+f060('eSku','SKU',p.sku)+f060('eBar','EAN/UPC',p.bar)+f060('eName','Descripción',p.name)+sel060('eFam','Familia',s.families||[],p.family)+f060('eBrand','Marca',p.brand)+sel060('eSup','Proveedor',(s.suppliers||[]).map(x=>x.name),p.supplier)+f060('eCost','Costo neto',p.cost,'number')+f060('ePrice','Precio unitario Odoo',p.price,'number')+f060('eNet','Precio neto',p.net,'number')+f060('eGross','Precio con impuestos',p.gross,'number')+sel060('eActive','Estado',['Activo','Inactivo'],p.active?'Activo':'Inactivo')+'</div><p>Stock y mínimo: mediante ajuste trazable.</p><button id="eSave" class="print">Guardar cambios</button>'+sb060('adjust',id,'Ajustar stock'));
 const k=p.net>0?p.gross/p.net:0,q=p.net>0?p.price/p.net:0;
 if(k&&q){const update=n=>{if(Number.isFinite(n)&&n>=0){$('eNet').value=n.toFixed(2);$('eGross').value=(n*k).toFixed(2);$('ePrice').value=(n*q).toFixed(2)}};$('eNet').onchange=()=>update(n060('eNet'));$('eGross').onchange=()=>update(n060('eGross')/k);$('ePrice').onchange=()=>update(n060('ePrice')/q)}else{$('eNet').readOnly=$('eGross').readOnly=true}
 $('eSave').onclick=async()=>{let b=$('eSave'),d={id,version:p.version,sku:v060('eSku'),bar:v060('eBar'),name:v060('eName'),family:v060('eFam'),brand:v060('eBrand'),supplier:v060('eSup'),cost:n060('eCost'),price:n060('ePrice'),active:v060('eActive')==='Activo'};if(!d.sku||!d.bar||!d.name||!d.family||!d.brand||!d.supplier||![d.cost,d.price].every(x=>Number.isFinite(x)&&x>=0))return AurisUI.notice('Complete la ficha');if(!await AurisUI.confirm('¿Guardar cambios?'))return;b.disabled=true;try{let r=await apply060('edit_product',d);if(!r?.number)throw Error(r?.error||'Sin confirmación');await sync();display('Producto actualizado','<p>Operación '+esc(r.number)+' registrada en Odoo.</p>')}catch(e){AurisUI.notice(e.message);if(b.isConnected)b.disabled=false}};
}

async function new060(mount=null){
 if(!admin060())return;const s=await api('mobile_snapshot'),tax=t=>[...new Set((s.taxes||[]).filter(x=>x.type===t&&!x.include&&x.amount===19).map(x=>String(x.amount)))];
 const formHTML='<div class="inline-fields">'+f060('nSku','SKU único')+f060('nBar','EAN/UPC')+f060('nName','Descripción')+sel060('nFam','Familia',s.families||[])+f060('nBrand','Marca')+sel060('nSup','Proveedor',(s.suppliers||[]).map(x=>x.name))+f060('nCost','Costo neto','','number')+f060('nQty','Stock inicial',0,'number')+sel060('nTax','IVA compra',tax('purchase'),'19')+sel060('nSale','IVA venta',tax('sale'),'19')+f060('nMargin','Recargo sobre costo (%)',20,'number')+f060('nNet','Precio neto','','number')+f060('nGross','Precio con IVA','','number')+'</div><div id="nFiscal" aria-live="polite"></div><p id="nMin"></p><button id="nSave" class="print">Validar ficha</button><div id="nResult"></div>'; if(mount){if(!mount.isConnected)return;mount.innerHTML=formHTML}else display('Crear producto / familia',formHTML);
 const update=()=>{let c=n060('nCost'),m=n060('nMargin'),t=n060('nSale');if([c,m,t].every(Number.isFinite)&&c>=0&&m>=0){$('nNet').value=(c*(1+m/100)).toFixed(2);$('nGross').value=(c*(1+m/100)*(1+t/100)).toFixed(2)}$('nFiscal').innerHTML=fiscalPreview063(c,m,t,n060('nTax'));$('nMin').textContent='Punto de reorden inicial: 20% del stock inicial; objetivo 100%.'};
 ['nCost','nMargin','nSale','nTax','nQty'].forEach(x=>$(x).oninput=update);const calc=from=>{let c=n060('nCost'),n=n060(from);if(from==='nGross')n/=1+n060('nSale')/100;if(c>0&&n>=c){$('nMargin').value=((n/c-1)*100).toFixed(6);update()}};$('nNet').onchange=()=>calc('nNet');$('nGross').onchange=()=>calc('nGross');update();
 $('nSave').onclick=async()=>{let b=$('nSave');b.disabled=true;try{let vals=['nSku','nBar','nName','nQty','nSup','nCost','nTax','nFam','nBrand','nMargin','nSale'].map(v060);let cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra','Familia','Marca','Margen','IVAVenta','CostoBruto','PrecioNeto','PrecioFinal'];let csv=[cols,[...vals,'','','']].map(x=>x.map(y=>'"'+String(y).replaceAll('"','""')+'"').join(',')).join('\n'),raw=btoa(String.fromCharCode(...new TextEncoder().encode(csv)));let r=await call('batch',['productos',raw]);if(!r.length||r.some(x=>x.errors.length)){$('nResult').textContent=r.map(x=>x.errors.join(' · ')).join(' · ')||'Sin filas válidas';return}if(await AurisUI.confirm('¿Registrar SKU validado?')){await call('batch',['productos',raw,true,crypto.randomUUID()]);await sync();display('Producto registrado','<p>Alta confirmada por Odoo. Configura el punto de reorden desde la ficha.</p>')}}catch(e){AurisUI.notice(e.message)}finally{if(b.isConnected)b.disabled=false}};
}
async function skuReport060(id,stats){if(!admin060())return;let p=get(id);if(!p)return;let r=(await call('report',[stats?'ventas':'movimientos'])).filter(x=>x.sku===p.sku);display((stats?'Estadísticas':'Historial')+' del SKU '+p.sku,'<p>'+esc(p.name)+' · Stock actual '+qty(p.stock)+'</p>'+(stats?'<p>Unidades vendidas netas: '+qty(r.reduce((s,x)=>s+Number(x.cantidad||0),0))+' · Total '+money(r.reduce((s,x)=>s+Number(x.total||0),0))+'</p>':'<p>Movimientos contabilizados por Odoo.</p>')+r.slice(0,200).map(x=>'<div class="audit-row"><b>'+esc(x.referencia||'Movimiento')+'</b><small>'+esc(x.fecha)+' · '+esc(x.cantidad)+' unidades'+(stats?' · '+money(x.total):'')+'</small></div>').join('')+(r.length?'':'<p>Sin registros.</p>')+sb060('detail',id,'Volver a ficha'))}
async function deliveries060(){const s=await api('mobile_snapshot'),ts=s.tickets.filter(t=>t.status==='Pagado'&&!t.data?.delivery);display('Productos pendientes de entrega','<p>Vouchers pagados sin entrega registrada. Confirmar no vuelve a descontar stock.</p>'+ts.map(t=>'<div class="delivery-card"><b>'+esc(t.number)+'</b><small>'+esc(t.by)+' · '+esc(t.date)+'</small>'+t.data.lines.map(l=>'<p>'+esc(l.sku)+' · '+esc(l.name)+' × '+qty(l.qty)+' · Entregadas '+qty(t.data.delivery_lines?.[l.id]||0)+'</p>').join('')+(s.cash?sb060('deliveryform',t.id,'Registrar entrega','print'):'')+'</div>').join('')+(ts.length?'':'<p>No hay entregas pendientes.</p>')+'<p>Las cantidades pendientes se conservan hasta completar la entrega.</p>')}
const run060=run;
run=async function(k){const [op,id]=k.split(':');
 if(op==='clearcart'){if(await AurisUI.confirm('¿Eliminar carrito sin emitir voucher?')){basket={};draw()}return}
 if(op==='deliveries')return deliveries060();
 if(op==='deliverweb'){const s=await api('mobile_snapshot'),t=s.tickets.find(x=>x.id===+id);if(!s.cash||!t||t.status!=='Pagado'||t.data.delivery)return AurisUI.notice('Entrega no autorizada o ya confirmada');if(await AurisUI.confirm('¿Confirmar entrega física completa?')){const r=await apply060('deliver',{ticket:t.key});if(!r?.number)throw Error(r?.error||'Entrega no confirmada');await deliveries060()}return}
 if(op==='skuhistory'||op==='skustats')return skuReport060(+id,op==='skustats');
 if(op==='skuedit')return edit060(+id);
 if(op==='productnew')return new060();
 if(op==='skutoggle'){if(!admin060())return;const s=await api('mobile_snapshot'),p=s.products.find(x=>x.id===+id);if(!p)return;if(await AurisUI.confirm((p.active?'¿Desactivar ':'¿Activar ')+p.sku+'?')){const d={id:p.id,version:p.version,sku:p.sku,bar:p.bar,name:p.name,family:p.family,brand:p.brand,supplier:p.supplier,cost:p.cost,price:p.price,active:!p.active};const r=await apply060('edit_product',d);if(!r?.number)throw Error(r?.error||'Estado no confirmado');await sync();return run060('detail:'+id)}return}
 if(op==='detail'){await run060(k);let p=get(id);if(p)content.insertAdjacentHTML('beforeend',skuActions060(p));return}
 if(op==='purchases'){if(!admin060())return;return display('Compras y recepción','<div class="sku-actions"><a href="/odoo/purchase">Órdenes de compra</a><a href="/odoo/receipts">Recepciones pendientes</a></div><button class="print" data-a="compras">Importar Excel / CSV</button>')}
 if(op==='returns'){if(!admin060())return;return display('Guías de despacho · Devolución a proveedor','<p>Abre la recepción original en Odoo, selecciona devolución, cantidad y motivo. Adjunta fotografías en la transferencia antes de validar. El retorno descuenta inventario una sola vez.</p><a class="print" href="/odoo/receipts">Abrir recepciones en Odoo</a><p>Documento interno sin validez tributaria SII.</p>')}
 if(op==='users'){if(!admin060())return;return display('Usuarios y permisos','<p>Crea o edita usuarios en Odoo. Para Vendedor–Cajero, selecciona usuario interno y Punto de venta: Administrador. Para Administrador de AURIS, asigna el rol Administrador del sistema. No asignes otros privilegios administrativos al operador.</p><a class="print" href="/odoo/users">Abrir usuarios en Odoo</a>')}
 if(op==='reportmenu'){if(!admin060())return;return display('Reportes y estadísticas',btn('report:ventas','Ventas y rentabilidad')+btn('report:compras','Compras')+btn('report:movimientos','Movimientos')+btn('report:inventario','Inventario')+btn('rotation','Rotación 30 días')+btn('audit','Auditoría reciente'))}
 if(op==='audit'){if(!admin060())return;const t=await api('tickets');return display('Auditoría reciente',t.rows.slice(0,100).map(x=>'<div class="audit-row"><b>'+esc(x.number)+' · '+esc(x.kind)+'</b><small>'+esc(x.by)+' · '+esc(x.date)+' · '+esc(x.status)+'</small></div>').join('')||empty)}
 return run060(k)
};

async function deliveryForm060(id){
 const s=await api('mobile_snapshot'),t=s.tickets.find(x=>x.id===id);
 if(!s.cash||!t||t.status!=='Pagado'||t.data.delivery)return AurisUI.notice('Entrega no autorizada o ya completada');
 const ls=t.data.lines.map(x=>({...x,left:Math.max(0,Number(x.qty)-Number(t.data.delivery_lines?.[x.id]||0))})).filter(x=>x.left>0);
 display('Entrega · '+t.number,'<p>Indica la cantidad que entregas ahora. No se vuelve a descontar inventario.</p>'+ls.map(x=>f060('dl'+x.id,esc(x.sku+' · '+x.name+' · Pendiente '+x.left),0,'number')).join('')+'<button id="dlConfirm" class="print">Confirmar entrega</button>');
 let event=null;
 $('dlConfirm').onclick=async()=>{let b=$('dlConfirm');if(!event){const vals=ls.map(x=>({id:x.id,qty:n060('dl'+x.id)}));if(vals.some((x,i)=>!Number.isFinite(x.qty)||x.qty<0||x.qty>ls[i].left)||!vals.some(x=>x.qty>0))return AurisUI.notice('Cantidad inválida o superior al pendiente');if(!await AurisUI.confirm('¿Registrar las cantidades entregadas?'))return;event={uid,key:crypto.randomUUID(),created:new Date().toISOString(),kind:'deliver_partial',data:{ticket:t.key,lines:vals.filter(x=>x.qty>0)}};ls.forEach(x=>$('dl'+x.id).disabled=true)}b.disabled=true;try{const r=await api('mobile_apply',event);if(!r?.number)throw Error(r?.error||'Sin confirmación');await deliveries060()}catch(e){AurisUI.notice('No se pudo confirmar. Reintenta la misma operación: '+e.message);if(b.isConnected)b.disabled=false}};
}
const runPartial060=run;
run=async function(k){if(k.startsWith('deliveryform:'))return deliveryForm060(+k.split(':')[1]);return runPartial060(k)};

const reasons060=['Deteriorado','Roto','Filtrado','Faltante','Vencido','Otro'];
function returnCard060(r){return '<section class="delivery-card"><b>'+esc(r.number)+' · '+esc(r.picking)+'</b><small>'+esc(r.supplier)+' · RUT '+esc(r.vat)+' · '+esc(r.sku)+' · '+esc(r.quantity)+' '+esc(r.unit)+'</small><p>'+esc(r.reason)+' · '+esc(r.state)+'</p><a class="print" href="/odoo/receipts/'+Number(r.picking_id)+'">Abrir transferencia en Odoo</a></section>'}
async function returnForm060(){
 if(!admin060())return;
 const [picks,history]=await Promise.all([api('return_candidates'),api('return_history')]);
 display('Guías de despacho · Devolución a proveedor','<p>Selecciona una recepción original. La guía crea una transferencia de retorno en Odoo, sin descontar stock hasta su validación física.</p><div class="inline-fields"><label>Recepción<select id="retPick">'+picks.map(p=>'<option value="'+p.id+'">'+esc(p.name+' · '+p.supplier)+'</option>').join('')+'</select></label><label>SKU<select id="retMove"></select></label><p id="retPartner"></p>'+f060('retQty','Cantidad a devolver',1,'number')+sel060('retReason','Motivo',reasons060)+f060('retNote','Observaciones complementarias')+'</div><p id="retMax"></p><label>Fotografías de respaldo (hasta 3 JPEG/PNG/WebP, 650 KB cada una)<input id="retPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><button id="retSave" class="print">Generar guía interna</button><h3>Guías anteriores</h3><input id="retFind" placeholder="Guía, proveedor o SKU"><div id="retHistory"></div>');
 function max(){const p=picks.find(x=>x.id===+v060('retPick')),l=p?.lines.find(x=>x.id===+v060('retMove'));$('retMax').textContent=l?'Máximo pendiente: '+l.qty+' '+l.unit:'No hay líneas disponibles';$('retQty').max=l?.qty||0;$('retSave').disabled=!l}
 function pick(){let p=picks.find(x=>x.id===+v060('retPick'));$('retPartner').textContent=p?p.supplier+' · RUT '+p.vat:'';$('retMove').innerHTML=(p?.lines||[]).map(x=>'<option value="'+x.id+'">'+esc(x.sku+' · '+x.name)+'</option>').join('');max()}
 function render(){let q=v060('retFind').toLowerCase();$('retHistory').innerHTML=history.filter(x=>[x.number,x.picking,x.supplier,x.sku].join(' ').toLowerCase().includes(q)).map(returnCard060).join('')||'<p>Sin guías registradas.</p>'}
 $('retPick').onchange=pick;$('retMove').onchange=max;$('retFind').oninput=render;pick();render();
 let event=null;
 $('retSave').onclick=async()=>{let b=$('retSave');b.disabled=true;try{if(!event){let p=picks.find(x=>x.id===+v060('retPick')),l=p?.lines.find(x=>x.id===+v060('retMove')),n=n060('retQty'),files=[...$('retPhotos').files];if(!l||!Number.isFinite(n)||n<=0||n>l.qty||files.length>3||files.some(f=>f.size>650000))throw Error('Verifica cantidad y tamaño de fotografías');let photos=await Promise.all(files.map(f=>new Promise((resolve,reject)=>{let rd=new FileReader();rd.onload=()=>resolve(String(rd.result).split(',')[1]);rd.onerror=reject;rd.readAsDataURL(f)})));if(!await AurisUI.confirm('¿Crear transferencia de devolución? El stock cambiará al validar en Odoo.'))return;event={uid,key:crypto.randomUUID(),picking:p.id,move:l.id,qty:n,reason:v060('retReason'),note:v060('retNote'),photos};['retPick','retMove','retQty','retReason','retNote','retPhotos'].forEach(x=>$(x).disabled=true)}const r=await api('supplier_return',event);if(!r?.number)throw Error('Sin confirmación del servidor');display('Guía interna '+r.number,returnCard060(r)+'<p>Recepción original '+esc(r.original)+' · Fotografías '+esc(r.photos)+'</p><p>Valida la transferencia en Odoo después de verificar el despacho físico. Sin validez tributaria SII.</p><button class="print" onclick="window.print()">Imprimir guía interna</button><button class="row" data-a="returns">Volver a guías</button>')}catch(e){AurisUI.notice(e.message||'No se pudo confirmar. Reintenta la misma operación.')}finally{if(b.isConnected)b.disabled=false}};
}
const runReturns060=run;
run=async function(k){if(k==='returns')return returnForm060();return runReturns060(k)};

/* Controles de carrito y lectura de catálogo del video. */
let taxCatalog060=new Map();
const posSell060=sell;
sell=async function(){taxCatalog060=new Map();await posSell060();try{let s=await api('mobile_snapshot');if(Array.isArray(s.products)){taxCatalog060=new Map(s.products.map(p=>[p.id,p]));if($('basket'))draw()}}catch{}};
const posDraw060=draw;
draw=function(){if(!$('basket'))return;posDraw060();let items=Object.entries(basket);if(!items.length)return;
 const valid=items.every(([id])=>taxCatalog060.has(+id));
 $('basket').innerHTML=items.map(([id,n])=>{let p=get(id),q=taxCatalog060.get(+id);return '<div class="row"><span>'+esc(p.sku)+' · '+esc(p.name)+'<small>'+money(q?.gross??p.price)+' / unidad</small></span><div class="sku-actions">'+sb060('stepcart',id,'−')+'<b>'+qty(n)+'</b><button data-a="stepplus:'+id+'">+</button>'+sb060('add',id,'Cantidad')+sb060('remove',id,'Eliminar','danger')+'</div></div>'}).join('');
 if(valid){const nt=items.reduce((s,[id,n])=>s+Math.round(taxCatalog060.get(+id).price*n/(taxCatalog060.get(+id).tax_included?1.19:1)+1e-8),0),gt=items.reduce((s,[id,n])=>s+Math.round(taxCatalog060.get(+id).price*n*(taxCatalog060.get(+id).tax_included?1:1.19)+1e-8),0);$('basket').insertAdjacentHTML('beforeend','<div class="sale-total"><div><span>Neto estimado</span><b>'+money(nt)+'</b></div><div><span>IVA / impuestos estimados</span><b>'+money(gt-nt)+'</b></div><div><span>Total estimado</span><b>'+money(gt)+'</b></div></div>')}
 $('basket').insertAdjacentHTML('beforeend','<p class="muted">Importes finales calculados y revalidados por Odoo al emitir.</p><button class="row" data-a="clearcart">Eliminar venta</button><button class="print" data-a="emit">Generar voucher interno</button>');
};
const find060=find;
find=function(mode){find060(mode);if(!$('q'))return;content.insertAdjacentHTML('afterbegin','<div class="sku-actions"><button data-a="camera">Activar cámara</button><button data-a="pause">Pausar cámara</button></div><video id="cam" playsinline muted style="width:100%;max-height:180px;display:none"></video>')};
const runCart060=run;
run=async function(k){let [op,id]=k.split(':');if(op==='stepplus'||op==='stepcart'){let p=get(id);if(!p)return;let n=(basket[id]||0)+(op==='stepplus'?1:-1);if(n>p.available)return AurisUI.notice('Stock disponible insuficiente');if(n<=0)delete basket[id];else basket[id]=n;draw();return}return runCart060(k)};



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

const catalogDisplay=display;
display=function(t,h){searchLayout(false);return catalogDisplay(t,h)};
const legacySearch=find;
find=function(mode){
 if(mode!=='buscar')return legacySearch(mode);
 display('Productos y catálogo',searchHTML(!!meta.admin));searchLayout(true);
 nav060.querySelectorAll('button,a').forEach(x=>x.removeAttribute('aria-current'));nav060.querySelector('[data-a=buscar]').setAttribute('aria-current','page');
 $('catalogCameraSlot').innerHTML='<video id="cam" playsinline muted hidden></video>';
 const render=wireCatalog(q=>search(q,meta.admin?catalog:active()),skuActions060,!!meta.admin,p=>p.unit||'un.',p=>p.gross??p.price);
 $('catalogRead').onclick=async()=>{const v=$('cam');if(stream){stopCamera();v.hidden=true;return}v.hidden=false;try{await camera()}catch(e){stopCamera();AurisUI.notice(e.message)}finally{v.hidden=true}};
 if(meta.admin){const mount=$('catalogCreate');mount.textContent='Cargando formulario…';new060(mount).catch(e=>{if(mount.isConnected)mount.textContent='No se pudo cargar el formulario: '+e.message});}
};
const sidebarSearch=document.querySelector('.desktop-nav [data-a=all]');if(sidebarSearch){const b=document.createElement('button');b.dataset.a='buscar';b.textContent='Buscar producto';sidebarSearch.before(b)}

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

function backEdit066(sku,id){find('buscar');if(sku&&$('q')){$('q').value=sku;$('q').oninput();document.querySelector('[data-sku-id="'+id+'"]')?.click()}}
edit060=async function(id){
 if(!admin060())return;
 try{const s=await api('mobile_snapshot'),p=s.products.find(x=>x.id===id);if(!p)throw Error('Producto no encontrado');
 display('Editar producto · '+p.sku,editMarkup066(p,s));
 wireEdit066(p,s,async(data,key,created)=>{const r=await api('mobile_apply',{uid,key,created,kind:'edit_product_full',data});if(!r?.number)throw Error(r?.error||'Sin confirmación');await sync();},backEdit066,(mount,done)=>{mount.innerHTML='<input type="file" accept="image/jpeg,image/png,image/webp">';mount.firstElementChild.onchange=()=>{const file=mount.firstElementChild.files[0];if(!file)return;if(file.size>650000)return AurisUI.notice('Máximo 650 KB');const reader=new FileReader();reader.onload=()=>done(reader.result.split(',')[1]);reader.readAsDataURL(file)}});
 }catch(e){AurisUI.notice(e.message)}
};
