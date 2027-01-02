function marginQuote(cost,rate,method,tax){
 if(![cost,rate,tax].every(Number.isFinite)||cost<0||rate<0||tax<0||tax>100||!['markup','margin'].includes(method)||(method==='margin'&&rate>=100))return null;
 const net=method==='margin'?cost/(1-rate/100):cost*(1+rate/100);
 return {net,tax:net*tax/100,total:net*(1+tax/100),markup:cost?((net-cost)/cost*100):null};
}
const marginHTML='<p>Simulación de precio. No modifica productos ni reglas existentes. Usa el IVA aplicable en Odoo.</p><div class="margin-preview"><label>Costo neto ($)<input id="mpcost" type="number" min="0" step="any" value="0"></label><label>Método<select id="mpmethod"><option value="markup">Recargo sobre costo</option><option value="margin">Margen sobre venta</option></select></label><label>Porcentaje (%)<input id="mprate" type="number" min="0" step="any" value="20"></label><label>IVA venta (%)<input id="mptax" type="number" min="0" max="100" step="any" value="19"></label><output id="mpresult" aria-live="polite"></output></div>';
function wireMargin(){const ids=['mpcost','mprate','mpmethod','mptax'];const update=()=>{const v=ids.map(id=>document.getElementById(id).value);const q=marginQuote(v[0]===''?NaN:Number(v[0]),v[1]===''?NaN:Number(v[1]),v[2],v[3]===''?NaN:Number(v[3]));document.getElementById('mpresult').textContent=q?'Precio neto '+money(q.net)+'\nIVA '+money(q.tax)+'\nPrecio final '+money(q.total)+(q.markup===null?'':'\nRecargo equivalente: '+q.markup.toFixed(2)+'%'):'Valores inválidos: el margen sobre venta debe ser menor a 100%.'};ids.forEach(id=>document.getElementById(id).addEventListener('input',update));update()}

const baseRefresh=refresh;
refresh=async function(){await baseRefresh();$('who').textContent=meta.admin?'Administrador':meta.cash?'Vendedor–Cajero':'Acceso restringido';document.querySelectorAll('[data-admin]').forEach(e=>e.hidden=!meta.admin);const out=document.getElementById('recent-sales');out.replaceChildren();for(const sale of sales.slice(0,5)){const item=document.createElement('div');item.className='recent-item';const label=document.createElement('span');label.textContent=sale.pos_reference||'Venta';const detail=document.createElement('small');detail.textContent=fmt(sale.date_order);label.append(detail);const amount=document.createElement('b');amount.textContent=money(sale.amount_total);item.append(label,amount);out.append(item)}if(!sales.length)out.textContent='No hay ventas confirmadas para mostrar.';};
const baseRun=run;
run=async function(k){if(k==='marginpreview'){if(!meta.admin)return AurisUI.notice('Función administrativa');display('Calculadora de márgenes',marginHTML);wireMargin();return}return baseRun(k)};
function networkUI(){document.getElementById('network-indicator').textContent=(navigator.onLine?'Red del dispositivo disponible':'Dispositivo sin red')+' · '+document.getElementById('state').textContent}
new MutationObserver(networkUI).observe(document.getElementById('state'),{childList:true,characterData:true,subtree:true});window.addEventListener('online',networkUI);window.addEventListener('offline',networkUI);networkUI();
document.querySelector('.desktop-nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;document.querySelectorAll('.desktop-nav button').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page')});document.querySelector('.desktop-nav [data-page=inicio]').setAttribute('aria-current','page');

 
// Detecta publicaciones nuevas del portal sin depender de la caché del navegador.
const aurisBuildMeta=document.querySelector('meta[name="auris-build"]');
const aurisBuild=aurisBuildMeta?.content||'';
let updateBanner=null,updateCheckBusy=false;
async function checkWebBuild(){
 if(updateCheckBusy||!aurisBuild||!navigator.onLine||document.hidden)return;
 updateCheckBusy=true;
 try{
  const response=await fetch('/odoo/buin?auris-version-check='+Date.now(),{cache:'no-store',credentials:'same-origin',headers:{'Cache-Control':'no-cache'}});
  if(!response.ok)return;
  const html=await response.text();
  const latest=new DOMParser().parseFromString(html,'text/html').querySelector('meta[name="auris-build"]')?.content;
  if(!latest||latest===aurisBuild||updateBanner)return;
  updateBanner=document.createElement('aside');
  updateBanner.setAttribute('role','status');
  updateBanner.setAttribute('aria-live','polite');
  updateBanner.style.cssText='position:fixed;z-index:10000;left:12px;right:12px;bottom:16px;max-width:560px;margin:auto;padding:14px 16px;border-radius:12px;background:#075795;color:#fff;box-shadow:0 6px 24px #0003;display:flex;align-items:center;justify-content:space-between;gap:12px;font:600 14px system-ui';
  const message=document.createElement('span');message.textContent='Hay una actualización web disponible ('+latest+').';
  const action=document.createElement('button');action.type='button';action.textContent='Actualizar';action.style.cssText='border:0;border-radius:8px;padding:10px 14px;background:#fff;color:#075795;font-weight:700;cursor:pointer';
  action.addEventListener('click',()=>location.reload());
  updateBanner.append(message,action);document.body.append(updateBanner);
 }catch(e){/* Mantener la sesión operativa si la consulta de versión falla. */}
 finally{updateCheckBusy=false}
}
setTimeout(checkWebBuild,2500);
setInterval(checkWebBuild,60000);
window.addEventListener('online',checkWebBuild);
window.addEventListener('focus',checkWebBuild);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkWebBuild()});


/* Normalización interna de fotografías de SKU: JPG optimizado antes de subir. */
const aurisImageJobs=new WeakMap();
async function aurisNormalizeSkuImage(input){
 const file=input.files?.[0];if(!file)return;
 const name=(file.name||'').toLowerCase(),imageLike=file.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(name);
 if(!imageLike)return;
 if(file.size>30*1024*1024){AurisUI.notice('La imagen supera 30 MB. Reduce su tamaño e inténtalo nuevamente.');input.value='';return}
 input.disabled=true;input.setAttribute('aria-busy','true');
 const job=(async()=>{
  let bitmap;
  try{
   if(typeof createImageBitmap!=='function')throw new Error('Este dispositivo no permite procesar la imagen automáticamente.');
   bitmap=await createImageBitmap(file);
   const max=1600,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{alpha:false});
   if(!ctx)throw new Error('No se pudo preparar la imagen.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('No se pudo convertir la imagen.')),'image/jpeg',.86));
   const base=(file.name||'producto').replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'-').slice(0,70)||'producto';
   const normalized=new File([blob],base+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
   const transfer=new DataTransfer();transfer.items.add(normalized);input.files=transfer.files;
   input.dataset.aurisImageReady='1';
   input.dispatchEvent(new Event('auris:image-ready',{bubbles:true}));
   AurisUI.notice('Fotografía optimizada automáticamente en JPG.');
  }catch(error){
   input.value='';delete input.dataset.aurisImageReady;
   AurisUI.notice('No se pudo procesar esta imagen. Prueba con JPG o PNG. '+(error?.message||''));
  }finally{if(bitmap)bitmap.close();input.disabled=false;input.removeAttribute('aria-busy');aurisImageJobs.delete(input)}
 })();
 aurisImageJobs.set(input,job);await job;
}
document.addEventListener('change',event=>{
 const input=event.target;
 if(input instanceof HTMLInputElement&&input.type==='file')aurisNormalizeSkuImage(input);
},true);
document.addEventListener('submit',async event=>{
 const form=event.target;
 if(!(form instanceof HTMLFormElement))return;
 const pending=[...form.querySelectorAll('input[type="file"]')].map(x=>aurisImageJobs.get(x)).filter(Boolean);
 if(!pending.length)return;
 event.preventDefault();await Promise.all(pending);
 if(form.isConnected)form.requestSubmit(event.submitter||undefined);
},true);
