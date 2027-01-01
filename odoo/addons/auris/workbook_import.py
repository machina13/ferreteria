"""Importación del libro de catálogo AURIS; datos derivados calculados en Odoo."""
import base64, io, hashlib, math, re, json, uuid, zipfile
from decimal import Decimal, ROUND_HALF_UP
from collections import Counter
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from odoo import Command
from .replenish067 import configure,levels
from odoo.exceptions import UserError

HEADERS={
 'Proveedores':['RUT_Proveedor','Razon_Social','Contacto','Telefono','Condicion_Pago','Margen_Proveedor'],
 'Productos':['SKU','Codigo_Barras','Nombre_Producto','Categoria','Marca','Unidad_Medida','Ubicacion','RUT_Proveedor','Costo_Neto','Margen_SKU_Manual','Margen_Aplicado','Precio_Neto_Venta','Precio_Venta_IVA','Stock_Inicial','Stock_Minimo','Stock_Actual','Estado_Stock'],
 'Entradas':['ID_Entrada','Fecha','RUT_Proveedor','N_Documento','Codigo_Barras_Escaner','SKU','Nombre_Producto','Cantidad','Costo_Unitario_Neto','Total_Neto'],
 'Salidas':['ID_Venta','Fecha','Tipo_Movimiento','Codigo_Barras_Escaner','SKU','Cantidad','Nombre_Producto','Precio_Venta_IVA','Total_Venta','Medio_Pago'],
 'App_Importacion_Masiva':['sku','barcode','name','category','brand','unit','cost_net','sale_price_tax_inc','stock_current','stock_min']}
CATEGORIES=[('Fijaciones y Tornillería',.65),('Gasfitería y PVC',.45),('Electricidad e Iluminación',.45),('Herramientas Manuales',.38),('Herramientas Eléctricas',.25),('Pinturas y Químicos',.35),('Cerrajería y Seguridad',.42),('Construcción y Obra Gruesa',.30),('Jardín y Riego',.45),('Adhesivos y Abrasivos',.50)]
def need(ok,msg):
 if not ok: raise UserError(msg)
def text(v):
 return '' if v is None else str(v).strip()
def number(v,label,lo=0,hi=1e12):
 try: n=float(v)
 except (ValueError,TypeError): raise UserError('Número inválido: '+label)
 need(math.isfinite(n) and lo<=n<=hi,'Fuera de rango: '+label)
 return n
def pct(v,label):
 if isinstance(v,str) and v.strip().endswith('%'): return number(v.strip()[:-1].replace(',','.'),label,0,10000)/100
 return number(v,label,0,100)
def rounded(n): return int(Decimal(str(n)).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
def rut(v):
 return re.sub(r'[^0-9K]','',text(v).upper().removeprefix('CL'))
def valid_rut(v):
 if not re.fullmatch(r'\d{7,8}[\dK]',v):return False
 r=11-sum(int(n)*(2+i%6) for i,n in enumerate(v[-2::-1]))%11
 return v[-1]==('0' if r==11 else 'K' if r==10 else str(r))
def template():
 w=Workbook();s=w.active;s.title='Config_Margenes'
 s.append(['CONFIGURACIÓN DE MÁRGENES DE GANANCIA E IMPUESTOS']);s.append([]);s.append(['PARÁMETRO GENERAL','VALOR','DESCRIPCIÓN']);s.append(['IVA_Chile',.19,'IVA sobre precio neto']);s.append(['Margen_General_Defecto',.40,'Recargo si no existe regla específica']);s.append([]);s.append([]);s.append(['CATEGORÍA','MARGEN_CATEGORIA','OBSERVACIÓN'])
 for a,b in CATEGORIES:s.append([a,b,'Recargo sobre costo'])
 for name,headers in HEADERS.items():w.create_sheet(name).append(headers)
 for name in w.sheetnames:
  sh=w[name];sh.freeze_panes='A2'
  for cell in sh[1]:cell.fill=PatternFill('solid',fgColor='075795');cell.font=Font(color='FFFFFF',bold=True)
  for col in sh.columns:sh.column_dimensions[col[0].column_letter].width=min(45,max(18,len(text(col[0].value))+3))
 for row in [3,8]:
  for c in s[row]:c.fill=PatternFill('solid',fgColor='075795');c.font=Font(color='FFFFFF',bold=True)
 for i in [4,5,*range(9,19)]:s.cell(i,2).number_format='0.00%'
 for i in range(2,502):
  p=w['Productos']
  # INDEX/MATCH with COUNT guards avoids treating blank percentage cells as zero.
  p.cell(i,11,f'=IF(A{i}="","",IF(ISNUMBER(J{i}),J{i},IF(COUNTIFS(Config_Margenes!$A$9:$A$508,D{i},Config_Margenes!$B$9:$B$508,"<>")>0,SUMIF(Config_Margenes!$A$9:$A$508,D{i},Config_Margenes!$B$9:$B$508),IF(COUNTIFS(Proveedores!$A$2:$A$501,H{i},Proveedores!$F$2:$F$501,"<>")>0,SUMIF(Proveedores!$A$2:$A$501,H{i},Proveedores!$F$2:$F$501),Config_Margenes!$B$5))))')
  for col,f in [(15,f'=IF(A{i}="","",MIN(N{i},IF(OR(F{i}="Kilo",F{i}="Litro",F{i}="Metro",F{i}="kg",F{i}="L",F{i}="m"),ROUNDUP(N{i}*0.2,2),ROUNDUP(N{i}*0.2,0))))'),(12,f'=IF(A{i}="","",ROUND(I{i}*(1+K{i}),0))'),(13,f'=IF(A{i}="","",ROUND(L{i}*(1+Config_Margenes!$B$4),0))'),(16,f'=IF(A{i}="","",N{i}+SUMIF(Entradas!$F$2:$F$501,A{i},Entradas!$H$2:$H$501)-SUMIF(Salidas!$E$2:$E$501,A{i},Salidas!$F$2:$F$501))'),(17,f'=IF(A{i}="","",IF(P{i}<=IF(O{i}="",2,O{i}),"REPONER","OK"))')]:p.cell(i,col,f)
  for c in [10,11]:p.cell(i,c).number_format='0.00%'
  for c in [1,2,8]:p.cell(i,c).number_format='@'
  w['Proveedores'].cell(i,1).number_format='@';w['Proveedores'].cell(i,6).number_format='0.00%'
  a=w['App_Importacion_Masiva']
  for c,src in enumerate('ABCDE FIMPO'.replace(' ',''),1):a.cell(i,c,f'=IF(Productos!A{i}="","",Productos!{src}{i})')
  en=w['Entradas'];en.cell(i,6,f'=IF(E{i}="","",IFERROR(INDEX(Productos!$A$2:$A$501,MATCH(E{i},Productos!$B$2:$B$501,0)),"NO EXISTE"))');en.cell(i,7,f'=IFERROR(INDEX(Productos!$C$2:$C$501,MATCH(F{i},Productos!$A$2:$A$501,0)),"")');en.cell(i,10,f'=IF(H{i}="","",H{i}*I{i})')
  sa=w['Salidas'];sa.cell(i,5,f'=IF(D{i}="","",IFERROR(INDEX(Productos!$A$2:$A$501,MATCH(D{i},Productos!$B$2:$B$501,0)),"NO EXISTE"))');sa.cell(i,7,f'=IFERROR(INDEX(Productos!$C$2:$C$501,MATCH(E{i},Productos!$A$2:$A$501,0)),"")');sa.cell(i,8,f'=IFERROR(INDEX(Productos!$M$2:$M$501,MATCH(E{i},Productos!$A$2:$A$501,0)),"")');sa.cell(i,9,f'=IF(F{i}="","",F{i}*H{i})')
  en.cell(i,5).number_format='@';sa.cell(i,4).number_format='@'
 s.column_dimensions['A'].width=36;s.column_dimensions['C'].width=70
 b=io.BytesIO();w.save(b);return base64.b64encode(b.getvalue()).decode()
def import_book(env,raw,commit=False,key='',expected=''):
 need(isinstance(raw,str) and 0<len(raw)<8000000,'Archivo demasiado grande')
 try:data=base64.b64decode(raw,validate=True)
 except Exception:raise UserError('Archivo inválido')
 digest=hashlib.sha256(data).hexdigest()
 if commit:
  need(expected==digest,'El archivo cambió desde la validación')
  key=str(uuid.UUID(key));env.cr.execute('SELECT pg_advisory_xact_lock(7720311)')
  old=env['auris.ticket'].sudo().search([('key','=',key)],limit=1)
  if old:
   need(old.kind=='workbook_import' and old.seller.id==env.uid and old.payload.get('hash')==digest,'Identificador en conflicto')
   return dict(number='AUR-'+str(old.id).zfill(6),count=old.payload['rows'])
 try:
  with zipfile.ZipFile(io.BytesIO(data)) as z:need(sum(x.file_size for x in z.infolist())<40000000,'Excel demasiado grande')
  w=load_workbook(io.BytesIO(data),read_only=True,keep_links=False)
 except Exception:raise UserError('Seleccione el archivo Excel .xlsx de AURIS')
 try:
  need(all(k in w.sheetnames for k in ['Config_Margenes','Proveedores','Productos']),'Faltan hojas Config_Margenes, Proveedores o Productos')
  def rows(name,n):
   sh=w[name];need((sh.max_row or 0)<=5001,'Máximo 5000 filas por hoja')
   return list(sh.iter_rows(max_col=n,values_only=True))
  cfg=rows('Config_Margenes',3);params={text(r[0]):r[1] for r in cfg}
  general=pct(params.get('Margen_General_Defecto'),'Margen general');iva=pct(params.get('IVA_Chile'),'IVA')
  need(abs(iva-.19)<1e-8,'IVA de compra y venta del 19% obligatorio')
  category={}
  for r in cfg[8:]:
   if text(r[0]) and r[1] not in (None,''):
    k=text(r[0]);need(k not in category,'Categoría duplicada: '+k);category[k]=pct(r[1],k)
  def table(name):
   rr=rows(name,len(HEADERS[name]));need(list(rr[0])==HEADERS[name],'Columnas incorrectas: '+name);return rr[1:]
  suppliers={};errors=[];report=[]
  for i,r in enumerate(table('Proveedores'),2):
   if not any(v not in (None,'') for v in r):continue
   k=rut(r[0]);name=text(r[1])
   try:
    need(valid_rut(k),'RUT inválido (dígito verificador)')
    need(name and k not in suppliers,'Proveedor vacío o RUT duplicado')
    suppliers[k]=dict(name=name,vat=k,contact=text(r[2]),phone=text(r[3]),term=text(r[4]),margin=pct(r[5],'Margen proveedor') if r[5] not in (None,'') else None)
   except UserError as ex:errors.append(dict(sheet='Proveedores',row=i,sku=text(r[0]),error=str(ex)))
  P=env['product.product'].with_context(active_test=False);partners=env['res.partner'].with_context(active_test=False);cats=env['pos.category'];U=env['uom.uom'];company=env.company
  tax={}
  for typ in ('sale','purchase'):
   default=company['account_'+typ+'_tax_id']
   ts=default if default and default.amount_type=='percent' and not default.price_include and abs(default.amount-iva*100)<1e-8 else env['account.tax'].search([('company_id','=',company.id),('type_tax_use','=',typ),('amount_type','=','percent'),('price_include','=',False),('amount','=',iva*100)],limit=2)
   need(len(ts)==1,'IVA '+typ+' no configurado de forma única en Odoo');tax[typ]=ts
  existing={}
  for p in partners.search([('vat','!=',False)]):existing.setdefault(rut(p.vat),[]).append(p)
  for k,v in suppliers.items():
   ps=existing.get(k,[])
   if len(ps)>1 or ps and (not ps[0].active or ps[0].name!=v['name']):errors.append(dict(sheet='Proveedores',row=0,sku=k,error='RUT duplicado, inactivo o razón social distinta en Odoo'))
   elif ps:v['id']=ps[0].id
  seen=set();bars=set();plans=[]
  for i,r in enumerate(table('Productos'),2):
   if not any(r[j] not in (None,'') for j in [0,1,2,3,4,5,6,7,8,9,13]):continue
   sku,bar,name,cat,brand,unit,shelf=map(text,r[:7]);k=rut(r[7])
   try:
    need(not any(isinstance(r[j],str) and r[j].startswith('=') for j in [0,1,2,3,4,5,6,7,8,9,13]),'No use fórmulas en campos de entrada')
    need(all([sku,bar,name,cat,brand,unit,k]),'Faltan campos obligatorios');need(sku.upper() not in seen and bar not in bars,'SKU o código duplicado en archivo')
    seen.add(sku.upper());bars.add(bar)
    need(not P.search(['|',('default_code','=ilike',sku),('barcode','=',bar)],limit=1),'SKU o código existente; no se sobrescribe')
    need(k in suppliers or len(existing.get(k,[]))==1 and existing[k][0].active and existing[k][0].supplier_rank>0,'Proveedor no válido o no definido')
    cost=number(r[8],'Costo neto',0.000001);stock=number(r[13],'Stock inicial')
    supmargin=suppliers.get(k,{}).get('margin')
    margin,source=(pct(r[9],'Margen SKU'),'SKU') if r[9] not in (None,'') else (category[cat],'Categoría') if cat in category else (supmargin,'Proveedor') if supmargin is not None else (general,'General')
    net=rounded(cost*(1+margin));gross=tax['sale'].compute_all(net,company.currency_id,1)['total_included']
    # Cada caja/bolsa/rollo se maneja como una unidad comercial, no se infiere contenido.
    unit_alias={'unidad':'Unidades','kilo':'kg','litro':'L','metro':'m'}.get(unit.lower(),unit)
    us=U.search([('name','=',unit_alias)],limit=2);need(len(us)<=1,'Unidad ambigua: '+unit)
    if us:need(us.compare(stock,us.round(stock))==0,'Stock incompatible con unidad de medida')
    else:need(stock==int(stock),'Stock fraccionario no permitido para empaque nuevo')
    cs=cats.search([('name','=',cat)],limit=2);need(len(cs)<=1,'Categoría ambigua')
    step=(us.rounding if us else .01) if unit_alias.lower() in ('kg','g','m','mm','m²','l','ml','tonelada') else 1
    minimum=min(stock, math.ceil(stock*.2/step-1e-9)*step)
    plan=dict(row=i,sku=sku,bar=bar,name=name,cat=cat,brand=brand,unit=unit_alias,shelf=shelf,supplier=k,cost=cost,stock=stock,minimum=minimum,margin=margin,source=source,net=net,gross=gross,unit_id=us.id,category_id=cs.id)
    plans.append(plan);report.append(dict(row=i,sku=sku,name=name,source=source,margin=margin*100,net=net,iva=gross-net,total=gross,n=stock,minimum=minimum,errors=[]))
   except UserError as ex:errors.append(dict(sheet='Productos',row=i,sku=sku,error=str(ex)))
  need(plans or errors,'No hay productos para importar')
  if not commit:return dict(rows=report,errors=errors,digest=digest,count=len(plans),general=general*100,iva=iva*100)
  need(not errors,'Corrija el archivo y valide nuevamente')
  loc=env['pos.config'].browse(1).picking_type_id.default_location_src_id
  need(loc,'Almacén POS no configurado')
  supplier_ids={};category_ids={};unit_ids={}
  for x in plans:
   k=x['supplier'];v=suppliers.get(k)
   if k not in supplier_ids:
    if existing.get(k):
     p=existing[k][0]
     if not p.supplier_rank:p.write({'supplier_rank':1})
    else:
     p=partners.create(dict(name=v['name'],vat=k[:-1]+'-'+k[-1],country_id=company.country_id.id,supplier_rank=1,phone=v['phone'] or False,comment='Contacto: '+v['contact']+'; condición de pago informada: '+v['term']))
    supplier_ids[k]=p.id
   cat=x['cat']
   if cat not in category_ids:category_ids[cat]=x['category_id'] or cats.create({'name':cat}).id
   un=x['unit']
   if un not in unit_ids:unit_ids[un]=x['unit_id'] or U.create({'name':un,'relative_uom_id':env.ref('uom.product_uom_unit').id,'relative_factor':1}).id
   p=P.create(dict(name=x['name'],default_code=x['sku'],barcode=x['bar'],is_storable=True,available_in_pos=True,auris_brand=x['brand'],pos_categ_ids=[Command.set([category_ids[cat]])],uom_id=unit_ids[un],standard_price=x['cost'],list_price=x['net'],taxes_id=[Command.set(tax['sale'].ids)],supplier_taxes_id=[Command.set(tax['purchase'].ids)],description_picking='Ubicación informada: '+x['shelf'] if x['shelf'] else False))
   env['product.supplierinfo'].create(dict(partner_id=supplier_ids[k],product_tmpl_id=p.product_tmpl_id.id,price=x['cost']))
   configure(env,p,loc,x['stock'])
   if x['stock']:
    q=env['stock.quant'].with_context(inventory_mode=True).create(dict(product_id=p.id,location_id=loc.id,inventory_quantity=x['stock']));q.action_apply_inventory();need(q.quantity==x['stock'],'Stock inicial no confirmado')
  # Merge only rules explicitly supplied, leaving unrelated existing rules intact.
  param=env['ir.config_parameter'].sudo();rules=json.loads(param.get_param('auris.margin_rules','[]'));merged={(r['type'],r['value']):r for r in rules}
  def rule(t,v,m):merged[t,v]=dict(type=t,value=v,margin=m*100)
  rule('general','',general)
  for k,v in category.items():rule('family',k,v)
  for k,v in suppliers.items():
   if v['margin'] is not None:rule('supplier',v['name'],v['margin'])
  for x in plans:
   if x['source']=='SKU':rule('sku',x['sku'],x['margin'])
  param.set_param('auris.margin_rules',json.dumps(list(merged.values())))
  ticket=env['auris.ticket'].sudo().create(dict(key=key,kind='workbook_import',seller=env.uid,status='Registrado',payload=dict(hash=digest,rows=len(plans))))
  return dict(number='AUR-'+str(ticket.id).zfill(6),count=len(plans))
 finally:w.close()
