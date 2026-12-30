/* AURIS: navegación y confirmaciones integradas, sin diálogos modales. */
(() => {
 const panel=document.getElementById('panel'), home=document.querySelector('main'), box=document.getElementById('inline-action');
 let pending=null, blocked=[];
 const block=()=>{blocked=[home,panel,document.querySelector('nav'),document.querySelector('.desktop-nav')].filter(Boolean).map(el=>[el,el.inert]);blocked.forEach(([el])=>el.inert=true)};
 const unblock=()=>{blocked.forEach(([el,prior])=>el.inert=prior);blocked=[]};
 const finish=value=>{if(!pending)return;const resolve=pending;pending=null;unblock();box.hidden=true;box.replaceChildren();resolve(value)};
 const cancel=()=>finish(null);
 const top=el=>el.scrollIntoView({block:'start',behavior:'auto'});
 window.AurisUI={
  notice(message){const out=document.getElementById('inline-notice');out.replaceChildren(document.createTextNode(String(message)));const close=document.createElement('button');close.type='button';close.textContent='Cerrar aviso';close.className='inline-dismiss';close.onclick=()=>out.hidden=true;out.append(close);out.hidden=false;top(out)},
  ask(message,value='',secret=false,confirmOnly=false){
   if(pending)return Promise.resolve(null);
   return new Promise(resolve=>{
    pending=resolve;block();box.replaceChildren();box.hidden=false;
    const label=document.createElement('label');label.textContent=String(message);box.append(label);
    let input=null;
    if(!confirmOnly){input=document.createElement('input');input.type=secret?'password':'text';input.value=String(value);if(secret){input.inputMode='numeric';input.autocomplete='off'}label.append(input)}
    const ok=document.createElement('button'),no=document.createElement('button');
    ok.type=no.type='button';ok.textContent='Confirmar';no.textContent='Cancelar';ok.className='inline-ok';no.className='inline-cancel';
    ok.onclick=()=>finish(confirmOnly?true:input.value);no.onclick=cancel;
    box.append(ok,no);box.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel()}else if(e.key==='Enter'&&e.target===input){e.preventDefault();ok.click()}};
    top(box);(input||no).focus({preventScroll:true});
   });
  },
  confirm(message){return this.ask(message,'',false,true)},
  prompt(message,value='',secret=false){return this.ask(message,value,secret,false)},
  back(){if(pending){cancel();return true}if(panel.open){panel.close();return true}return false}
 };
 Object.defineProperty(panel,'open',{get:()=>!panel.hidden});
 panel.openPage=()=>{home.hidden=true;panel.hidden=false;top(panel)};
 panel.close=()=>{cancel();panel.hidden=true;home.hidden=false;window.scrollTo(0,0);if(typeof panel.onclose==='function')panel.onclose();panel.dispatchEvent(new Event('close'))};
})();
