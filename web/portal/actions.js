const content=$('content'),panel=$('panel')
$('close').onclick=()=>panel.close()
const titles={buscar:'Buscar producto',precio:'Consultar precio',stock:'Consultar stock',ventas:'Mis ventas',voucher:'Reimprimir voucher',ayuda:'Ayuda',mas:'Más opciones'}
function show(mode){
 if(mode==='inicio'){scrollTo({top:0,behavior:'smooth'});sync();return}
 $('title').textContent=titles[mode];if(!panel.open)panel.showModal()
 panel.scrollTop=0
 if(['buscar','precio','stock'].includes(mode)){
 content.innerHTML='<input type="search" id="filter" placeholder="Nombre, código o código de barras" aria-label="Buscar producto"><div id="list"></div>'
 const norm=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const render=()=>{$('list').innerHTML=products.filter(p=>norm([p.name,p.default_code,p.barcode].join(' ')).includes(norm($('filter').value.trim()))).map(p=>{
 let stock=qty(p.qty_available)+' '+esc(p.uom_id[1]),price=money(p.lst_price)
 return '<div class="row"><div>'+esc(p.name)+'<small class="muted">'+esc(p.default_code||'')+' · '+(mode==='stock'?price:stock)+'</small></div><b>'+(mode==='stock'?stock:price)+'</b></div>'
 }).join('')||'<p>Sin productos para mostrar.</p>'}
 $('filter').oninput=render;render();$('filter').focus()
 }else if(mode==='ventas'||mode==='voucher'){
 content.innerHTML=sales.filter(o=>o.user_id[0]===uid).map(o=>'<button class="row" data-order="'+o.id+'"><div>'+esc(o.pos_reference)+'<small class="muted">'+date(o.date_order).toLocaleString('es-CL',{timeZone:zone})+'</small></div><b>'+money(o.amount_total)+' ›</b></button>').join('')||'<p>Todavía no hay ventas.</p>'
 }else if(mode==='mas'){
 content.innerHTML='<a class="row" href="/odoo/point-of-sale">Administrar caja en Odoo ›</a><button class="row" data-page="stock">Inventario ›</button><button class="row" data-page="voucher">Reimprimir voucher ›</button><button class="row" data-page="ayuda">Ayuda ›</button><a class="row" href="/web/session/logout?redirect=/web/login">Cerrar sesión ›</a>'
 }else content.innerHTML='<p><b>Vender</b><br>En Nueva venta abre la caja, elige productos y pulsa Pagar. Puedes cerrar la vista de caja para volver al inicio.</p><p><b>Consultar</b><br>Busca por nombre o por código, por ejemplo F007. En Mis ventas, toca un pedido para imprimir su copia.</p><p><b>Actualizar</b><br>Actualiza el catálogo y las ventas registradas en Odoo. El servidor local registra las operaciones aunque no haya Internet. Se necesita conexión a la red del local.</p><p>Demostración sin validez tributaria.</p>'
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-page],[data-order]');if(!b)return
 if(b.dataset.page)return show(b.dataset.page)
 const o=sales.find(x=>x.id===+b.dataset.order);if(!o)return
 $('title').textContent='Copia de venta';content.textContent='Cargando…'
 try{
 const lines=await read('pos.order.line',[['order_id','=',o.id]],['product_id','qty','price_subtotal_incl'])
 content.innerHTML='<h2>Ferretería Buin</h2><p>'+esc(o.pos_reference)+' · '+esc(o.user_id[1])+' · Pagado · Neto '+money(o.amount_total-o.amount_tax)+' · IVA '+money(o.amount_tax)+' · '+date(o.date_order).toLocaleString('es-CL',{timeZone:zone})+'</p>'+lines.map(l=>'<div class="row"><span>'+qty(l.qty)+' × '+esc(l.product_id[1])+'</span><b>'+money(l.price_subtotal_incl)+'</b></div>').join('')+'<div class="row"><strong>Total</strong><b>'+money(o.amount_total)+'</b></div><p class="muted">Copia de demostración · Sin validez tributaria</p><button class="print" id="print">Imprimir copia</button> <button data-page="ventas">Volver</button>'
 $('print').onclick=()=>window.print()
 }catch{content.textContent='No se pudo cargar el detalle. Actualiza e intenta de nuevo.'}
})
