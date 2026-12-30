"""Integration QA: use only isolated aurisqa databases."""
import uuid,base64,csv,io
from datetime import datetime,timezone
from odoo.exceptions import UserError
assert env.cr.dbname.startswith('aurisqa'), 'Never run on the production database'
A=env['auris.ticket'].with_user(env.ref('base.user_admin'))
stamp=lambda:datetime.now(timezone.utc).isoformat()
key=lambda:str(uuid.uuid4())
def event(kind,data,actor=A):return dict(uid=actor.env.uid,kind=kind,data=data,key=key(),created=stamp())
def apply(d,actor=A):return actor.operate('mobile_apply',d)
def rejected(fn):
 try:
  with env.cr.savepoint():fn()
 except UserError:return
 raise AssertionError('Expected rejection')
def csv64(rows):
 b=io.StringIO();csv.writer(b).writerows(rows);return base64.b64encode(b.getvalue().encode()).decode()
def snap():return A.operate('mobile_snapshot')
def product(sku):return next(p for p in snap()['products'] if p['sku']==sku)
tag=uuid.uuid4().hex[:8];supplier='QA proveedor '+tag;sku='QA-'+tag;bar='QA-BAR-'+tag
apply(event('partner',dict(name=supplier,supplier=True,customer=False,active=True)))
fam=snap()['families'][0]
cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra','Familia','Marca','Margen','IVAVenta','CostoBruto','PrecioNeto','PrecioFinal']
row=[sku,bar,'QA 060 producto',10,supplier,100,'',fam,'QA',20,'','','','']
apply(event('batch',dict(mode='productos',raw=csv64([cols,row]))))
p=product(sku);before=p['stock']
d=dict(uid=A.env.uid,key=key(),created=stamp(),paid=False,items=[dict(id=p['id'],sku=sku,qty=2,price=p['price'],gross=p['gross'])])
v=A.operate('mobile_sale',d);method=next(m for m in snap()['methods'] if m['cash'])
pay=event('pay',dict(ticket=d['key'],parts=[dict(method=method['id'],amount=v['data']['total'])]))
apply(pay);assert product(sku)['stock']==before-2
first=event('deliver_partial',dict(ticket=d['key'],lines=[dict(id=p['id'],qty=1)]))
r=apply(first);assert apply(first)==r and not r['result']['data'].get('delivery')
assert r['result']['data']['delivery_lines'][str(p['id'])]==1
rejected(lambda:apply(event('deliver_partial',dict(ticket=d['key'],lines=[dict(id=p['id'],qty=2)]))))
final=event('deliver_partial',dict(ticket=d['key'],lines=[dict(id=p['id'],qty=1)]))
r=apply(final);assert apply(final)==r and r['result']['data']['delivery']
rejected(lambda:apply(event('deliver',dict(ticket=d['key']))))
assert product(sku)['stock']==before-2
print('PASS: real Odoo sale/pay, partial delivery, overshoot rejection, UUID replay, complete delivery, no additional stock movement')
cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra','Documento','Fecha','Observaciones','CostoBruto','Subtotal','Impuesto','Total']
row=[sku,bar,'QA 060 producto',4,supplier,100,'','QA-DOC-'+tag,datetime.now().date().isoformat(),'QA','','','','']
apply(event('batch',dict(mode='compras',raw=csv64([cols,row]))))
pick=next(r for r in snap()['receipts'] if r['supplier']==supplier)
apply(event('receipt',dict(id=pick['id'],lines=[dict(id=x['id'],qty=4,version=x['version']) for x in pick['lines']])))
p=product(sku);assert p['stock']==before+2
c=next(x for x in A.operate('return_candidates') if x['id']==pick['id'])
m=next(x for x in c['lines'] if x['sku']==sku)
png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jxVQAAAAASUVORK5CYII='
req=dict(uid=A.env.uid,key=key(),picking=c['id'],move=m['id'],qty=1,reason='Roto',note='QA evidencia',photos=[png])
r=A.operate('supplier_return',req);assert A.operate('supplier_return',req)==r
assert product(sku)['stock']==p['stock']
assert any(x['number']==r['number'] and x['photos']==1 for x in A.operate('return_history'))
ret=env['stock.picking'].browse(r['picking_id']);assert ret.return_id.id==pick['id']
assert env['ir.attachment'].search_count([('res_model','=','stock.picking'),('res_id','=',ret.id),('name','like','AURIS-devolucion-')])==1
rejected(lambda:A.operate('supplier_return',dict(req,key=key(),qty=4)))
ret.move_ids.write({'quantity':1,'picked':True})
ret.button_validate()
assert ret.state=='done' and product(sku)['stock']==p['stock']-1
print('PASS: native supplier return, photo attachment, UUID replay, history, quantity validation and one physical stock movement')
env.cr.rollback()
print('QA 0.6.0 OK; transactions rolled back in isolated copy')

