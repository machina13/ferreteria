if(location.pathname==='/web/login'){
 document.documentElement.classList.add('buin-login')
 document.documentElement.lang='es-CL'
 document.title='Iniciar sesión · Ferretería Buin'
 document.addEventListener('DOMContentLoaded',()=>{
  const form=document.querySelector('.oe_login_form')
  if(!form)return
  form.querySelector('label[for=login]').textContent='Usuario'
  form.querySelector('[name=login]').placeholder='Escribe tu usuario'
  form.querySelector('button[type=submit]').textContent='Entrar a la ferretería'
  const dest=form.querySelector('input[name=redirect]')
  if(dest&&(!dest.value||['/','/web','/odoo'].includes(dest.value)))dest.value='/odoo/buin'
 })
}
