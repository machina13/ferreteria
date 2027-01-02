function marginQuote(cost,rate,method,tax){
 if(![cost,rate,tax].every(Number.isFinite)||cost<0||rate<0||tax<0||tax>100||!['markup','margin'].includes(method)||(method==='margin'&&rate>=100))return null;
 const net=method==='margin'?cost/(1-rate/100):cost*(1+rate/100);
 return {net,tax:net*tax/100,total:net*(1+tax/100),markup:cost?((net-cost)/cost*100):null};
}
const marginHTML='<p>Simulación de precio. No modifica productos ni reglas existentes. Usa el IVA aplicable en Odoo.</p><div class="margin-preview"><label>Costo neto ($)<input id="mpcost" type="number" min="0" step="any" value="0"></label><label>Método<select id="mpmethod"><option value="markup">Recargo sobre costo</option><option value="margin">Margen sobre venta</option></select></label><label>Porcentaje (%)<input id="mprate" type="number" min="0" step="any" value="20"></label><label>IVA venta (%)<input id="mptax" type="number" min="0" max="100" step="any" value="19"></label><output id="mpresult" aria-live="polite"></output></div>';
function wireMargin(){const ids=['mpcost','mprate','mpmethod','mptax'];const update=()=>{const v=ids.map(id=>document.getElementById(id).value);const q=marginQuote(v[0]===''?NaN:Number(v[0]),v[1]===''?NaN:Number(v[1]),v[2],v[3]===''?NaN:Number(v[3]));document.getElementById('mpresult').textContent=q?'Precio neto '+money(q.net)+'\nIVA '+money(q.tax)+'\nPrecio final '+money(q.total)+(q.markup===null?'':'\nRecargo equivalente: '+q.markup.toFixed(2)+'%'):'Valores inválidos: el margen sobre venta debe ser menor a 100%.'};ids.forEach(id=>document.getElementById(id).addEventListener('input',update));update()}

function marginPreview(){if(!access('admin'))return;show('Calculadora de márgenes',marginHTML);wireMargin()}
function closeManagementDrawer(){const d=document.getElementById('managementDrawer'),b=document.getElementById('drawerBackdrop'),t=document.getElementById('managementToggle');d.classList.remove('open');d.setAttribute('aria-hidden','true');d.hidden=true;b.hidden=true;document.body.classList.remove('drawer-open');t.setAttribute('aria-expanded','false')}
function openManagementDrawer(){if(!(db.uid&&!db.loggedOut&&unlocked&&db.admin)){AurisUI.notice('Función restringida por Odoo');return}const d=document.getElementById('managementDrawer'),b=document.getElementById('drawerBackdrop'),t=document.getElementById('managementToggle');d.hidden=false;b.hidden=false;requestAnimationFrame(()=>d.classList.add('open'));d.setAttribute('aria-hidden','false');document.body.classList.add('drawer-open');t.setAttribute('aria-expanded','true')}
document.getElementById('managementToggle').addEventListener('click',()=>document.getElementById('managementDrawer').hidden?openManagementDrawer():closeManagementDrawer());
document.getElementById('managementClose').addEventListener('click',closeManagementDrawer);
document.getElementById('drawerBackdrop').addEventListener('click',closeManagementDrawer);
document.getElementById('managementDrawer').addEventListener('click',e=>{if(e.target.closest('button[onclick]'))closeManagementDrawer()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeManagementDrawer()});
let drawerTouchStart=null;
document.addEventListener('touchstart',e=>{if(e.touches.length===1)drawerTouchStart={x:e.touches[0].clientX,y:e.touches[0].clientY,open:!document.getElementById('managementDrawer').hidden}},{passive:true});
document.addEventListener('touchend',e=>{if(!drawerTouchStart||e.changedTouches.length!==1)return;const dx=e.changedTouches[0].clientX-drawerTouchStart.x,dy=e.changedTouches[0].clientY-drawerTouchStart.y;if(Math.abs(dy)<70){if(!drawerTouchStart.open&&drawerTouchStart.x<28&&dx>75)openManagementDrawer();else if(drawerTouchStart.open&&dx< -75)closeManagementDrawer()}drawerTouchStart=null},{passive:true});
const baseDraw=draw;
draw=function(){baseDraw();const allowed=db.uid&&!db.loggedOut&&unlocked&&db.admin;document.getElementById('managementToggle').hidden=!allowed;const out=document.getElementById('recent-sales');out.replaceChildren();if(!db.uid||db.loggedOut||!unlocked){out.textContent='Inicia sesión y sincroniza para consultar.';return}for(const t of ticketList().slice(0,5)){const item=document.createElement('div');item.className='recent-item';const label=document.createElement('span');label.textContent=t.ref||'Voucher local';const detail=document.createElement('small');detail.textContent=t.status+' · '+format(t.date);label.append(detail);const amount=document.createElement('b');amount.textContent=money(t.total);item.append(label,amount);out.append(item)}if(!out.children.length)out.textContent='No hay movimientos registrados.'};
draw();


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
