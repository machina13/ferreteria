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
let products=[],sales=[],uid,loading=false
const money=n=>'$'+Math.round(n).toLocaleString('es-CL'),qty=n=>n.toLocaleString('es-CL'),zone='America/Santiago'
const day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(d)
const date=s=>new Date(s.replace(' ','T')+'Z')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
async function rpc(path,params={}){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method:'call',params,id:1}),signal:AbortSignal.timeout(15000)})
 const j=await r.json()
 if(j.error?.code===100||j.error?.data?.name?.includes('SessionExpired')){location.replace('/web/login?redirect=/odoo/buin');throw Error('Sesión vencida')}
 if(j.error) throw Error(j.error.data?.message||j.error.data?.name||'Error de Odoo')
 return j.result
}
const read=(model,domain,fields,options={})=>rpc('/web/dataset/call_kw/'+model+'/search_read',{model,method:'search_read',args:[domain],kwargs:{fields,context:{lang:'es_CL',tz:zone},...options}})
const paid=[['config_id','=',1],['state','in',['paid','done','invoiced']]]
async function sync(){
 if(loading)return
 loading=true;$('refresh').disabled=true
 try{
 const s=await rpc('/web/session/get_session_info')
 if(!s.uid){location.replace('/web/login?redirect=/odoo/buin');return}
 uid=s.uid;$('hello').textContent='Hola, '+s.name;$('who').textContent='Sesión · '+s.username
 const [p,v]=await Promise.all([read('product.product',[['available_in_pos','=',true],['sale_ok','=',true]],['name','default_code','barcode','lst_price','qty_available','uom_id'],{order:'name'}),read('pos.order',paid,['date_order','user_id','pos_reference','amount_total','amount_tax','state'],{order:'date_order desc,id desc'})])
 products=p;sales=v
 const today=v.filter(x=>day(date(x.date_order))===day(new Date()))
 await refresh()
 $('state').textContent='En línea';$('state').className='ok';$('when').textContent='Actualizado · '+new Date().toLocaleTimeString('es-CL',{timeZone:zone,hour:'2-digit',minute:'2-digit'})
 }catch(e){console.warn(e.message);$('state').className='';$('state').textContent=navigator.onLine?'Sin actualizar':'Sin conexión';$('when').textContent='Reintenta sincronizar'}
 finally{loading=false;$('refresh').disabled=false}
}
$('refresh').onclick=async()=>{try{await flush();await sync()}catch(e){AurisUI.notice(e.message)}}
window.addEventListener('pageshow',sync)
window.addEventListener('online',sync)
window.addEventListener('offline',()=>{$('state').className='';$('state').textContent='Sin conexión'})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
if('serviceWorker' in navigator)navigator.serviceWorker.register('/web/service-worker.js',{scope:'/odoo'}).catch(()=>{})
