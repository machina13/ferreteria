import uuid,base64,csv,io
from datetime import datetime,timezone
from odoo.exceptions import UserError
A=env['auris.ticket'].with_user(env.ref('base.user_admin'))
U=A.with_user(env['res.users'].search([('login','=','demo')]))
stamp=datetime.now(timezone.utc).isoformat()
def key():return str(uuid.uuid4())
def event(kind,data,actor=A):
 return dict(uid=actor.env.uid,kind=kind,data=data,key=key(),created=stamp)
def apply(d,actor=A):
 return actor.operate('mobile_apply',d)
def rejected(fn):
 try:
  with env.cr.savepoint():fn()
 except UserError:return
 raise AssertionError('debió rechazar')
def csv64(rows):
 b=io.StringIO();csv.writer(b).writerows(rows);return base64.b64encode(b.getvalue().encode()).decode()
def snapshot(actor=A):return actor.operate('mobile_snapshot')
def product(sku):return next(p for p in snapshot()['products'] if p['sku']==sku)
s=snapshot();assert s['admin'] and not snapshot(U)['admin'] and not snapshot(U)['cash']
print('roles y catálogo OK')
p=next(x for x in s['products'] if x['available']>3);sku=p['sku'];before=p['stock']
d=dict(uid=U.env.uid,key=key(),created=stamp,paid=False,items=[dict(id=p['id'],sku=sku,qty=1,price=p['price'],gross=p['gross'])])
v=U.operate('mobile_sale',d);assert product(sku)['stock']==before
assert U.operate('mobile_sale',d)['number']==v['number']
method=next(m for m in s['methods'] if m['cash'])
pay=event('pay',dict(ticket=d['key'],parts=[dict(method=method['id'],amount=p['gross'])],verification=dict(confirmed=True,channel='cash')))
rejected(lambda:apply(dict(pay,uid=U.env.uid,key=key()),U))
a=apply(pay);assert product(sku)['stock']==before-1
assert apply(pay)==a and product(sku)['stock']==before-1
assert U.operate('mobile_sale',d)['status']=='Pagado'
delivery=event('deliver',dict(ticket=d['key']))
received=apply(delivery);assert apply(delivery)==received and received['result']['data']['delivery']['by']
rejected(lambda:apply(dict(delivery,key=key())))
assert product(sku)['stock']==before-1
assert env['pos.order'].browse(a['result']['order']).date_order.date()==datetime.fromisoformat(stamp).date()
print('voucher, cobro, fecha real, reintento, permisos y stock OK')
bad=dict(d,key=key(),items=[dict(d['items'][0],gross=p['gross']+1)])
rejected(lambda:U.operate('mobile_sale',bad))
assert not env['auris.ticket'].sudo().search([('key','=',bad['key'])])
print('conflicto de precio sin escrituras parciales OK')
# Authorize a real quoted price that differs from the current price, then pay exactly once.
testprice=p['price']-100
record=env['product.product'].browse(p['id'])
testgross=record.taxes_id.compute_all(testprice,env.company.currency_id,1,product=record)['total_included']
original=dict(d,key=key(),items=[dict(d['items'][0],price=testprice,gross=testgross)])
rejected(lambda:U.operate('mobile_sale',original))
review=event('review_sale',dict(sale=original,reason='QA autorización precio'))
r=apply(review);assert apply(review)==r
assert r['result']['data']['total']==testgross
assert U.operate('mobile_sale',original)['status']=='Pendiente de pago'
pay2=event('pay',dict(ticket=original['key'],parts=[dict(method=method['id'],amount=testgross)],verification=dict(confirmed=True,channel='cash')))
apply(pay2);apply(pay2);assert product(sku)['stock']==before-2
assert U.operate('mobile_sale',original)['status']=='Pagado'
print('conciliación autorizada de precio y pago OK')
sup=event('partner',dict(name='QA Proveedor 04',supplier=True,customer=False,active=True))
pr=apply(sup);assert apply(sup)==pr
supplier=pr['result']['name'];fam=snapshot()['families'][0]
r=event('rules',dict(rules=[dict(type='general',value='',margin=20),dict(type='sku',value='QA-AUR04',margin=30)]));apply(r)
cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra','Familia','Marca','Margen','IVAVenta','CostoBruto','PrecioNeto','PrecioFinal']
row=['QA-AUR04','QA-04001','QA producto',4,supplier,100,'',fam,'QA','','','','','']
b=event('batch',dict(mode='productos',raw=csv64([cols,row])))
result=apply(b);assert apply(b)==result
p=product('QA-AUR04');assert p['stock']==4 and p['price']==130
rejected(lambda:apply(dict(b,key=key())))
edit=event('edit_product',dict(id=p['id'],version=p['version'],name=p['name'],sku=p['sku'],bar=p['bar'],price=140,cost=100,family=fam,brand='QA',supplier=supplier,active=True))
apply(edit);assert product('QA-AUR04')['price']==140
rejected(lambda:apply(dict(edit,key=key())))
a=event('adjust',dict(id=p['id'],sku=p['sku'],before=4,count=3,reason='Conteo QA'))
apply(a);apply(a);assert product('QA-AUR04')['stock']==3
rejected(lambda:apply(dict(a,key=key())))
apply(event('minimum',dict(id=p['id'],sku=p['sku'],minimum=8)))
assert product('QA-AUR04')['minimum']==8
print('contactos, margen, alta, duplicados, edición, ajustes y mínimo OK')
cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra','Documento','Fecha','Observaciones','CostoBruto','Subtotal','Impuesto','Total']
row=['QA-AUR04','QA-04001','QA producto',4,supplier,100,'','QA-DOC04',datetime.now().date().isoformat(),'QA','','','','']
b=event('batch',dict(mode='compras',raw=csv64([cols,row])))
result=apply(b);assert apply(b)==result and product('QA-AUR04')['stock']==3
pick=next(r for r in snapshot()['receipts'] if r['supplier']==supplier)
receipt=event('receipt',dict(id=pick['id'],lines=[dict(id=x['id'],qty=2,version=x['version']) for x in pick['lines']]))
result=apply(receipt);assert apply(receipt)==result and product('QA-AUR04')['stock']==5
assert any(r['supplier']==supplier and sum(l['qty'] for l in r['lines'])==2 for r in snapshot()['receipts'])
print('compra, recepción parcial y reintentos OK')
row[7]='QA-OFFLINE-DOC04'
purchase=event('batch',dict(mode='compras',raw=csv64([cols,row])))
apply(purchase)
receive_new=event('receipt_new',dict(purchase_key=purchase['key'],supplier=supplier,doc=row[7],lines=[dict(sku='QA-AUR04',qty=2)]))
a=apply(receive_new);assert apply(receive_new)==a and product('QA-AUR04')['stock']==7
print('compra y recepción creadas offline en orden correcto OK')
assert snapshot()['reports']['ventas'] and snapshot()['reports']['compras']
env.cr.rollback()
print('QA 04 OK; revertido')
