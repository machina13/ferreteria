"""Run against laboratory Odoo using shell; rollback all fixture sales."""
import uuid
from datetime import datetime,timezone
from odoo.exceptions import UserError
from odoo import Command
from odoo.addons.auris.replenish067 import migrate,levels
T=env['auris.ticket'];P=env['product.product'];cfg=env['pos.config'].browse(1)
loc=cfg.picking_type_id.default_location_src_id
def catalog():return T.operate('catalog')
def get(i):return next(x for x in catalog() if x['id']==i)
def rejected(fn):
    try:
        with env.cr.savepoint():fn()
    except UserError:return
    raise AssertionError('Expected rejection')
def event(kind,data,actor=T):
    return dict(uid=actor.env.uid,key=str(uuid.uuid4()),created=datetime.now(timezone.utc).isoformat(),kind=kind,data=data)
def issue(p,q):
    return T.operate('venta',dict(key=str(uuid.uuid4()),items=[dict(id=p['id'],qty=q)]))
def pay(v,method,channel,ref='',confirmed=True):
    return dict(id=v['id'],parts=[dict(method=method,amount=v['data']['total'])],verification=dict(confirmed=confirmed,channel=channel,reference=ref))
try:
    migrate(env)
    baseline=catalog()
    for x in baseline:
        p=P.browse(x['id'])
        assert (x['minimum'],x['target'])==levels(p,x['stock']),x['sku']
    print('PASS baseline',len(baseline),'SKU')
    p=next(x for x in baseline if x['sku']=='FIJ-001')
    cash=cfg.payment_method_ids.filtered(lambda m:m.is_cash_count and m.journal_id)[:1].id
    bank=cfg.payment_method_ids.filtered(lambda m:m.journal_id.type=='bank')[:1].id
    assert cash and bank
    v=issue(p,2)
    assert v['status']=='Pendiente de pago' and v['number'].startswith('AUR-') and not v['order']
    assert get(p['id'])['stock']==p['stock']
    assert get(p['id'])['available']==p['available']-2
    assert v['data']['net']+sum(x['total']-x['net'] for x in v['data']['lines'])==v['data']['total']
    rejected(lambda:T.operate('pay',pay(v,bank,'transfer','',True)))
    rejected(lambda:T.operate('pay',pay(v,bank,'transfer','QA-067-A',False)))
    bad=pay(v,bank,'transfer','QA-067-A');bad['parts'][0]['amount']-=1
    rejected(lambda:T.operate('pay',bad))
    rejected(lambda:T.operate('mobile_apply',event('deliver',{'ticket':T.browse(v['id']).key})))
    assert get(p['id'])['stock']==p['stock']
    seller=env['res.users'].search([('login','=','demo')],limit=1)
    assert seller and seller.has_group('point_of_sale.group_pos_manager')
    operator=T.with_user(seller)
    snapshot=operator.operate('mobile_snapshot')
    assert snapshot['cash'] and not snapshot['admin']
    rejected(lambda:operator.report('ventas'))
    r=operator.operate('pay',pay(v,bank,'transfer','QA-067-A'))
    assert r['status']=='Pagado' and r['order']
    assert r['data']['payment_verification']['reference']=='QA-067-A'
    assert r['data']['payment_verification']['confirmed'] and r['data']['payment_verification']['uid']==seller.id
    order=env['pos.order'].browse(r['order'])
    assert order.state=='paid' and all(m.state=='done' for m in order.picking_ids)
    assert get(p['id'])['stock']==p['stock']-2
    rejected(lambda:T.operate('pay',pay(v,bank,'transfer','QA-067-A')))
    d=event('deliver',{'ticket':T.browse(v['id']).key})
    assert T.operate('mobile_apply',d)==T.operate('mobile_apply',d)
    assert get(p['id'])['stock']==p['stock']-2
    print('PASS voucher',r['number'],'total',r['data']['total'],'stock',p['stock'],'->',p['stock']-2,'transferencia y entrega única')
    v2=issue(p,1)
    rejected(lambda:T.operate('pay',pay(v2,bank,'transfer','qa-067-a')))
    assert get(p['id'])['stock']==p['stock']-2
    T.operate('cancel',dict(id=v2['id']))
    assert get(p['id'])['stock']==p['stock']-2
    print('PASS duplicate reference and cancel')
    # Real mobile API, sale pending, explicit confirmation and replay.
    c=get(p['id']);sale=dict(uid=env.uid,key=str(uuid.uuid4()),created=datetime.now(timezone.utc).isoformat(),paid=False,items=[dict(id=p['id'],sku=p['sku'],qty=1,price=p['price'],gross=p['gross'])])
    m=T.operate('mobile_sale',sale);assert T.operate('mobile_sale',sale)['number']==m['number']
    assert get(p['id'])['stock']==c['stock']
    pe=event('pay',dict(ticket=sale['key'],parts=[dict(method=cash,amount=m['data']['total'])],verification=dict(confirmed=True,channel='cash')))
    rr=T.operate('mobile_apply',pe);assert rr==T.operate('mobile_apply',pe)
    assert get(p['id'])['stock']==c['stock']-1
    print('PASS mobile payment retry')
    # Sell to the threshold: actual physical quantity drives replenishment.
    c=get(p['id']);v3=issue(p,c['stock']-c['minimum'])
    T.operate('pay',pay(v3,cash,'cash'))
    low=get(p['id']);assert low['stock']==low['minimum'] and low['target']==p['target'] and low['reorder_qty']==p['target']-low['stock']
    print('PASS threshold',low['sku'],low['stock'],low['minimum'],low['target'],low['reorder_qty'])
    # Real purchase order and receipt; purchasing alone does not change stock.
    prod=P.browse(p['id'])
    po=env['purchase.order'].create(dict(partner_id=prod.seller_ids[0].partner_id.id,order_line=[Command.create(dict(product_id=prod.id,product_qty=low['reorder_qty'],price_unit=prod.standard_price))]))
    po.button_confirm()
    assert get(p['id'])['stock']==low['stock']
    pick=po.picking_ids.filtered(lambda r:r.state not in ('done','cancel'))[:1];pick.action_assign()
    for move in pick.move_ids:
        move.quantity=move.product_uom_qty;move.picked=True
    pick.button_validate()
    assert pick.state=='done'
    filled=get(p['id']);assert filled['stock']==p['target'] and filled['reorder_qty']==0
    print('PASS restored 100%')
finally:
    env.cr.rollback()
print('QA067 OK - rollback')
