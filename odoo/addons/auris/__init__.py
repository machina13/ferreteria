from odoo import models,fields,api,Command
from odoo.exceptions import UserError
import math, re,uuid
from .delivery import delivery_update
from .fiscal066 import vat19
from .replenish067 import configure
def check(v,msg):
    if not v: raise UserError(msg)
class Product(models.Model):
    _inherit='product.product'
    auris_brand=fields.Char('Marca')
class ProductTemplate(models.Model):
    _inherit='product.template'
    @api.constrains('taxes_id','supplier_taxes_id','available_in_pos','sale_ok')
    def _auris_vat_required(self):
        company=self.env.company
        for p in self.filtered(lambda p:p.available_in_pos and p.sale_ok):
            check(vat19(p.taxes_id,company,'sale') and vat19(p.supplier_taxes_id,company,'purchase'),'El catálogo POS requiere IVA de compra y venta del 19%')

class Ticket(models.Model):
    _name='auris.ticket'
    _description='Registro de operaciones AURIS'
    key=fields.Char(required=True)
    kind=fields.Char(required=True)
    payload=fields.Json()
    status=fields.Char(default='Pendiente de pago')
    seller=fields.Many2one('res.users',required=True)
    cashier=fields.Many2one('res.users')
    order=fields.Many2one('pos.order')
    _unique=models.Constraint('UNIQUE(key)','Operación ya registrada')
    @api.model
    def operate(self,op,d=None):
        e=self.env
        u=e.user
        admin=u.has_group('base.group_system')
        cash=admin or u.has_group('point_of_sale.group_pos_manager')
        check(admin or u.has_group('point_of_sale.group_pos_user'),'Acceso restringido')
        T=self.sudo()
        d=d or {}
        if op=='workbook_import':
            check(admin,'Solo administrador')
            from .workbook_import import template,import_book
            if d.get('template'):return dict(raw=template())
            return import_book(e,d.get('raw',''),bool(d.get('commit')),d.get('key',''),d.get('digest',''))
        P=e['product.product']
        cfg=e['pos.config'].browse(1)
        loc=cfg.picking_type_id.default_location_src_id
        from datetime import timedelta
        now=fields.Datetime.now()
        def held(exclude=0):
            totals={}
            for row in T.search([('kind','=','venta'),('status','=','Pendiente de pago'),('create_date','>',now-timedelta(minutes=15)),('id','!=',exclude)]):
                for x in row.payload['lines']:
                    totals[x['id']]=totals.get(x['id'],0)+x['qty']
            return totals
        if op in ('return_candidates','return_history','supplier_return'):
            check(admin,'Solo administrador')
            picks=e['stock.picking']
            def remaining(move):
                used=sum(r.product_uom._compute_quantity(r.quantity if r.state=='done' else r.product_uom_qty,move.product_uom) for r in move.returned_move_ids if r.state!='cancel')
                return max(0,move.product_uom.round(move.quantity-used))
            def receipt_moves(picking):
                return picking.move_ids.filtered(lambda m:m.state=='done' and m.location_id.usage=='supplier' and m.location_dest_id.usage=='internal')
            if op=='return_candidates':
                out=[]
                for p in picks.search([('company_id','=',e.company.id),('picking_type_code','=','incoming'),('state','=','done')],order='date_done desc,id desc',limit=200):
                    lines=[dict(id=m.id,sku=m.product_id.default_code or '',name=m.product_id.name,qty=remaining(m),unit=m.product_uom.name) for m in receipt_moves(p) if remaining(m)>0]
                    if lines:out.append(dict(id=p.id,name=p.name,supplier=p.partner_id.name or '',vat=p.partner_id.vat or '',date=str(p.date_done),lines=lines))
                return out
            if op=='return_history':
                rows=[]
                for t in T.search([('kind','=','supplier_return')],order='id desc',limit=200):
                    data=t.payload.get('result') or {}
                    p=picks.browse(data.get('picking_id',0)).exists()
                    if p and p.company_id==e.company:rows.append(dict(data,number='AUR-'+str(t.id).zfill(6),state=p.state,by=t.seller.name,date=str(t.create_date)))
                return rows
            import base64,binascii,hashlib,json
            from markupsafe import escape
            key=str(uuid.UUID(d['key']))
            check(int(d['uid'])==u.id,'Reingrese con la cuenta original')
            photos=d.get('photos') or []
            check(isinstance(photos,list) and len(photos)<=3,'Máximo tres fotografías')
            evidence=[]
            for photo in photos:
                check(isinstance(photo,str) and len(photo)<=900000,'Fotografía demasiado grande')
                try:raw=base64.b64decode(photo,validate=True)
                except (ValueError,binascii.Error):raise UserError('Fotografía inválida')
                check(0<len(raw)<=650000,'Fotografía demasiado grande')
                ext='jpg' if raw.startswith(b'\xff\xd8\xff') else 'png' if raw.startswith(b'\x89PNG\r\n\x1a\n') else 'webp' if raw[:4]==b'RIFF' and raw[8:12]==b'WEBP' else ''
                check(ext,'Solo JPEG, PNG o WebP')
                evidence.append((ext,photo,hashlib.sha256(raw).hexdigest()))
            digest=hashlib.sha256(json.dumps(dict(d,photos=[x[2] for x in evidence]),sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
            e.cr.execute("SELECT pg_advisory_xact_lock(7720312)")
            old=T.search([('key','=',key)])
            if old:
                check(old.seller==u and old.kind=='supplier_return' and old.payload.get('digest')==digest,'Identificador o datos en conflicto')
                return dict(old.payload['result'],number='AUR-'+str(old.id).zfill(6))
            p=picks.browse(int(d['picking'])).exists()
            check(len(p)==1 and p.company_id==e.company and p.state=='done' and p.picking_type_code=='incoming','Recepción original inválida')
            e.cr.execute('SELECT id FROM stock_picking WHERE id=%s FOR UPDATE',[p.id])
            move=receipt_moves(p).filtered(lambda m:m.id==int(d['move']))
            check(len(move)==1,'SKU no pertenece a recepción')
            n=float(d['qty']);reason=str(d.get('reason',''));note=str(d.get('note','')).strip()
            check(math.isfinite(n) and n>0 and move.product_uom.compare(n,move.product_uom.round(n))==0 and move.product_uom.compare(n,remaining(move))<=0,'Cantidad inválida o superior a lo recibido pendiente de devolver')
            check(reason in ('Deteriorado','Roto','Filtrado','Faltante','Vencido','Otro') and len(note)<=2000 and (reason!='Otro' or note),'Motivo inválido')
            with e.cr.savepoint():
                wizard=e['stock.return.picking'].with_context(active_model='stock.picking',active_id=p.id,active_ids=[p.id]).create({'picking_id':p.id})
                line=wizard.product_return_moves.filtered(lambda x:x.move_id==move)
                check(len(line)==1,'No se pudo identificar línea original')
                wizard.product_return_moves.write({'quantity':0})
                line.quantity=n
                action=wizard.action_create_returns()
                ret=picks.browse(action['res_id']).exists()
                check(ret and ret.return_id==p,'No se creó transferencia de retorno')
                attachments=[]
                for i,(ext,photo,_) in enumerate(evidence,1):
                    att=e['ir.attachment'].create(dict(name='AURIS-devolucion-'+str(i)+'.'+ext,datas=photo,res_model='stock.picking',res_id=ret.id))
                    attachments.append(att.id)
                ret.message_post(body=escape('AURIS · '+reason+' · '+note+' · Registrado por '+u.name),attachment_ids=attachments)
                result=dict(picking_id=ret.id,picking=ret.name,original=p.name,supplier=p.partner_id.name or '',vat=p.partner_id.vat or '',sku=move.product_id.default_code or '',product=move.product_id.name,quantity=n,unit=move.product_uom.name,reason=reason,note=note,state=ret.state,photos=len(attachments))
                row=T.create(dict(key=key,kind='supplier_return',seller=u.id,status='Retorno creado',payload=dict(digest=digest,result=result)))
                return dict(result,number='AUR-'+str(row.id).zfill(6))
        if op=='board':
            extra=[]
            if admin:
                for model,domain,label,path in [('sale.order',[('state','in',['draft','sent'])],'Cotización','sales'),('purchase.order',[('state','in',['draft','sent','to approve'])],'Compra por confirmar','purchase'),('stock.picking',[('state','not in',['done','cancel']),('picking_type_code','=','incoming')],'Recepción pendiente','receipts')]:
                    for row in e[model].search(domain):
                        extra.append(dict(name=label+' · '+row.name,link='/odoo/'+path+'/'+str(row.id)))
            sessions=e['pos.session'].sudo().search([('config_id','=',1)],order='id desc',limit=15)
            return dict(pending=extra,backup=e['ir.config_parameter'].sudo().get_param('auris.backup'),session=cfg.current_session_id.state,shifts=[dict(name=r.name,user=r.user_id.name,state=r.state,start=str(r.start_at),opening=r.cash_register_balance_start,closing=r.cash_register_balance_end_real,difference=r.cash_register_difference) for r in sessions] if cash else [])
        def info(t):
            return dict(expiry=str(t.create_date+timedelta(minutes=15)),id=t.id,number='AUR-'+str(t.id).zfill(6),kind=t.kind,status=t.status,data=t.payload,date=str(t.create_date),by=t.seller.name,cashier=t.cashier.name,updated=str(t.write_date),order=t.order.id,payment_date=str(t.order.date_order) if t.order else None)
        def product_version(p):
            import hashlib,json
            return hashlib.sha256(json.dumps([p.name,p.default_code,p.barcode,p.lst_price,p.standard_price,p.auris_brand,p.pos_categ_ids.ids,p.seller_ids.mapped('partner_id').ids,p.active,p.uom_id.id,p.description_sale,p.description_picking,p.taxes_id.ids,p.supplier_taxes_id.ids,str(p.write_date),str(p.product_tmpl_id.write_date)],ensure_ascii=False,default=str).encode()).hexdigest()
        if op=='mobile_snapshot':
            products=self.operate('catalog')
            for item in products:
                p=P.browse(item['id'])
                taxes=p.taxes_id.filtered(lambda a:a.company_id==e.company)
                calc=taxes.compute_all(p.lst_price,e.company.currency_id,1,product=p)
                item.update(gross=calc['total_included'],net=calc['total_excluded'],tax=calc['total_included']-calc['total_excluded'],version=product_version(p))
                if not admin:item.pop('cost',None)
            domain=[('kind','=','venta')]
            if not cash:domain.append(('seller','=',u.id))
            tickets=[dict(info(t),key=t.key,original=t.payload.get('mobile',{}).get('created')) for t in T.search(domain,order='id desc',limit=1000)]
            methods=[dict(id=m.id,name=m.name,cash=bool(m.is_cash_count),bank=m.journal_id.type=='bank') for m in cfg.payment_method_ids if m.journal_id]
            out=dict(uid=u.id,name=u.name,admin=admin,cash=cash,products=products,tickets=tickets,methods=methods,server_time=str(now),session=cfg.current_session_id.state)
            if admin:
                out.update(units=[dict(id=x.id,name=x.name) for x in e['uom.uom'].search([])],suppliers=[dict(id=x.id,name=x.name,vat=x.vat or '',version=str(x.write_date)) for x in e['res.partner'].search([('supplier_rank','>',0)])],
                    partners=[dict(id=x.id,name=x.name,vat=x.vat or '',phone=x.phone or '',email=x.email or '',supplier=x.supplier_rank>0,customer=x.customer_rank>0,active=x.active,version=str(x.write_date)) for x in e['res.partner'].with_context(active_test=False).search(['|',('supplier_rank','>',0),('customer_rank','>',0)],limit=3000)],
                    families=e['pos.category'].search([]).mapped('name'),taxes=[dict(id=x.id,amount=x.amount,type=x.type_tax_use,include=x.price_include) for x in e['account.tax'].search([('company_id','=',e.company.id),('amount_type','=','percent'),('type_tax_use','in',['sale','purchase'])])],
                    receipts=[dict(id=x.id,name=x.name,doc=x.origin or '',supplier=x.partner_id.name,lines=[dict(id=m.id,product=m.product_id.id,name=m.product_id.name,sku=m.product_id.default_code,qty=m.product_uom_qty,version=str(m.write_date)) for m in x.move_ids if m.state not in ('done','cancel')]) for x in e['stock.picking'].search([('picking_type_code','=','incoming'),('state','not in',['done','cancel'])],limit=500)],
                    reports={k:self.report(k) for k in ('ventas','compras','movimientos')},rules=__import__('json').loads(e['ir.config_parameter'].sudo().get_param('auris.margin_rules','[]')))
            return out
        if op=='mobile_apply':
            from datetime import datetime,timezone
            import json,base64,csv,io
            kind=d['kind']; key=str(uuid.UUID(d['key'])); a=d.get('data') or {}
            check(d['uid']==u.id,'Reingrese con la cuenta original')
            try:
                event_time=datetime.fromisoformat(d['created'].replace('Z','+00:00')).astimezone(timezone.utc).replace(tzinfo=None)
            except Exception:raise UserError('Fecha de operación inválida')
            check(event_time<=now+timedelta(minutes=10),'Reloj del teléfono incorrecto')
            e.cr.execute("SELECT pg_advisory_xact_lock(7720312)")
            old=T.search([('key','=',key)])
            if old:
                check(old.seller==u and old.payload.get('mobile_event')==d,'Identificador o datos en conflicto')
                return dict(number='AUR-'+str(old.id).zfill(6),result=old.payload.get('result'),status=old.status)
            result={}
            with e.cr.savepoint():
                if kind=='review_sale':
                    check(admin,'Requiere administrador')
                    original=a['sale'];seller=e['res.users'].browse(int(original['uid'])).exists()
                    check(seller and seller.active and (seller.has_group('point_of_sale.group_pos_user') or seller.has_group('base.group_system')) and a['reason'].strip(),'Vendedor activo y motivo requeridos')
                    skey=str(uuid.UUID(original['key']))
                    old_sale=T.search([('key','=',skey)])
                    check(not old_sale,'Voucher ya registrado; no se reemplaza')
                    items=[]
                    for i in original['items']:
                        p=P.browse(int(i['id'])).exists() if int(i['id'])>0 else P.search([('default_code','=',i.get('sku'))],limit=2)
                        check(len(p)==1,'Producto sin sincronizar')
                        items.append(dict(i,id=p.id))
                    v=self.with_user(seller).operate('venta',dict(key=skey,items=items))
                    t=T.browse(v['id']);lines=[]
                    for x in t.payload['lines']:
                        i=next(v for v in items if v['id']==x['id']);p=P.browse(x['id']);price=float(i['price'])
                        check(math.isfinite(price) and price>=0,'Precio inválido')
                        taxes=p.taxes_id.filtered(lambda z:z.company_id==e.company)
                        calc=taxes.compute_all(price,e.company.currency_id,x['qty'],product=p)
                        check(e.company.currency_id.round(float(i['gross'])*x['qty'])==calc['total_included'],'IVA cambió; requiere revisión contable')
                        lines.append(dict(x,price=price,net=calc['total_excluded'],total=calc['total_included']))
                    t.payload=dict(lines=lines,total=sum(x['total'] for x in lines),net=sum(x['net'] for x in lines),mobile=original,approved_price=dict(by=u.name,reason=a['reason'],date=str(now)))
                    check(not original.get('paid'),'Registre primero el voucher pendiente y confirme el pago por separado')
                    result=info(t)
                elif kind in ('pay','cancel','deliver','deliver_partial'):
                    check(cash,'Requiere caja autorizada')
                    target=T.search([('kind','=','venta'),('key','=',str(uuid.UUID(a['ticket'])) )])
                    check(target,'Primero sincronice el voucher original')
                    if kind in ('deliver','deliver_partial'):
                        e.cr.execute('SELECT id FROM auris_ticket WHERE id=%s FOR UPDATE',[target.id])
                        target.invalidate_recordset()
                        check(target.status=='Pagado' and not target.payload.get('delivery'),'Entrega requiere pago confirmado y no debe duplicarse')
                        requested=a.get('lines') if kind=='deliver_partial' else None
                        if kind=='deliver_partial':
                            check(isinstance(requested,list) and requested,'Indique cantidades a entregar')
                            for line in requested:
                                product=P.browse(int(line['id'])).exists()
                                amount=float(line['qty'])
                                check(product and math.isfinite(amount) and amount>0 and product.uom_id.compare(amount,product.uom_id.round(amount))==0,'Unidad de entrega inválida')
                        try:
                            quantities,complete=delivery_update(target.payload,requested)
                        except (ValueError,ArithmeticError) as ex:
                            raise UserError(str(ex))
                        payload=dict(target.payload,delivery_lines=quantities)
                        if complete:
                            payload['delivery']=dict(by=u.name,date=d['created'])
                        target.payload=payload
                        result=info(target)
                    else:
                        params=dict(id=target.id)
                        if kind=='pay':
                            params['parts']=a['parts']
                            params['verification']=a.get('verification')
                            check(all(cfg.payment_method_ids.filtered(lambda m:m.id==int(part['method']) and m.journal_id) for part in params['parts']),'Medio de pago no configurado')
                        result=self.operate(kind,params)
                        if kind=='pay':
                            check(target.order,'Orden no creada')
                            target.order.write(dict(date_order=event_time))
                            target.order.payment_ids.write(dict(payment_date=event_time))
                            target.payload=dict(target.payload,payment_original=d['created'],payment_verification=dict(target.payload['payment_verification'],device_confirmation_time=d['created']))
                            result=info(target)
                else:
                    check(admin,'Requiere administrador')
                    if kind in ('adjust','minimum'):
                        p=P.browse(int(a['id'])).exists() if int(a['id'])>0 else P.search([('default_code','=',a.get('sku'))],limit=2)
                        check(len(p)==1,'Producto no encontrado')
                        result=self.operate(kind,dict(a,id=p.id,key=key))
                    elif kind=='batch':
                        raw=a['raw']; mode=a['mode']
                        result=self.batch(mode,raw,False)
                        check(not any(x['errors'] for x in result),'Errores en lote: '+ '; '.join(str(x['row'])+': '+', '.join(x['errors']) for x in result if x['errors'])[:800])
                        self.batch(mode,raw,True,key)
                        result=dict(count=len(result),mode=mode)
                    elif kind=='edit_product_full':
                        import base64
                        p=P.with_context(active_test=False).browse(int(a['id'])).exists()
                        check(len(p)==1 and p.available_in_pos and p.sale_ok,'Producto no encontrado')
                        e.cr.execute('SELECT id FROM product_product WHERE id=%s FOR UPDATE',[p.id])
                        e.cr.execute('SELECT id FROM product_template WHERE id=%s FOR UPDATE',[p.product_tmpl_id.id])
                        p.invalidate_recordset();p.product_tmpl_id.invalidate_recordset()
                        check(product_version(p)==a['version'],'Ficha cambió; sincronice y revise')
                        sku=a['sku'].strip();bar=a['bar'].strip();name=a['name'].strip()
                        check(sku and bar and name and a['brand'].strip(),'SKU, código, nombre y marca obligatorios')
                        check(not P.with_context(active_test=False).search([('id','!=',p.id),'|',('barcode','=',bar),('default_code','=ilike',sku)],limit=1),'SKU o código duplicado')
                        cost=float(a['cost']);price=float(a['price'])
                        check(all(math.isfinite(x) and 0<=x<=1e12 for x in (cost,price)),'Importes inválidos')
                        cat=e['pos.category'].search([('name','=',a['family'])],limit=2)
                        sup=e['res.partner'].browse(int(a.get('supplier_id') or 0)).exists()
                        unit=e['uom.uom'].browse(int(a['unit_id'])).exists()
                        check(len(cat)==1 and unit and unit.active and (not sup or sup.active and sup.supplier_rank>0),'Categoría, proveedor o unidad inválidos')
                        taxes=p.taxes_id.filtered(lambda x:x.company_id==e.company and x.active)
                        check(vat19(taxes,e.company,'sale') and vat19(p.supplier_taxes_id,e.company,'purchase'),'IVA 19% obligatorio')
                        check(bool(taxes.price_include)==bool(a['tax_included']),'Configuración fiscal cambió')
                        m=p.orderpoint_ids.filtered(lambda x:x.location_id==loc)[:1]
                        minimum=float(a['minimum']);count=float(a['count']);before=float(a['before'])
                        check(all(math.isfinite(x) and 0<=x<=1e12 for x in (minimum,count)),'Stock o mínimo inválido')
                        check((m.product_min_qty if m else None)==a.get('minimum_before'),'Punto de reorden cambió; sincronice')
                        # Absolute stock count must be based on the same physical count.
                        if count!=before:
                            check(a.get('reason','').strip(),'Motivo de ajuste obligatorio')
                            self.operate('adjust',dict(id=p.id,count=count,before=before,reason=a['reason'],key=str(uuid.uuid4())))
                        if minimum!=(m.product_min_qty if m else None):
                            self.operate('minimum',dict(id=p.id,minimum=minimum,key=str(uuid.uuid4())))
                        vals=dict(name=name,default_code=sku,barcode=bar,lst_price=price,standard_price=cost,auris_brand=a['brand'].strip(),pos_categ_ids=[Command.set(cat.ids)],description_sale=a.get('description',''),description_picking=a.get('location_note',''),active=bool(a['active']))
                        if p.uom_id!=unit:vals['uom_id']=unit.id
                        if a.get('photo'):
                            photo=a['photo'];check(isinstance(photo,str) and len(photo)<=900000,'Fotografía demasiado grande')
                            try:raw=base64.b64decode(photo,validate=True)
                            except Exception:raise UserError('Fotografía inválida')
                            check(raw.startswith(b'\xff\xd8') or raw.startswith(b'\x89PNG\r\n\x1a\n') or (raw[:4]==b'RIFF' and raw[8:12]==b'WEBP'),'Formato de imagen inválido')
                            vals['image_1920']=photo
                        elif a.get('remove_photo'):vals['image_1920']=False
                        p.write(vals)
                        if sup:
                            si=p.seller_ids.filtered(lambda x:x.partner_id==sup)[:1]
                            seq=min(p.seller_ids.mapped('sequence') or [10])-1
                            if si:si.write(dict(price=cost,sequence=seq))
                            else:e['product.supplierinfo'].create(dict(partner_id=sup.id,product_tmpl_id=p.product_tmpl_id.id,price=cost,sequence=seq))
                        else:check(not p.seller_ids,'Seleccione proveedor; no se eliminan referencias de compra')
                        result=dict(id=p.id,sku=sku)
                    elif kind=='edit_product':
                        p=P.browse(int(a['id'])).exists()
                        check(len(p)==1 and product_version(p)==a['version'],'Ficha cambió; descargue la ficha y revise')
                        sku=a['sku'].strip();bar=a['bar'].strip();name=a['name'].strip()
                        check(sku and bar and name,'SKU, código y descripción obligatorios')
                        check(not P.with_context(active_test=False).search([('id','!=',p.id),'|',('barcode','=',bar),('default_code','=',sku)],limit=1),'Código duplicado')
                        price=float(a['price']);cost=float(a['cost'])
                        check(math.isfinite(price) and math.isfinite(cost) and price>=0 and cost>=0,'Importes inválidos')
                        cat=e['pos.category'].search([('name','=',a['family'])],limit=2)
                        sup=e['res.partner'].search([('name','=',a['supplier']),('supplier_rank','>',0)],limit=2)
                        check(len(cat)==1 and (len(sup)==1 or not p.seller_ids and a['supplier']=='SIN PROVEEDOR') and a['brand'].strip(),'Familia, marca y proveedor requeridos')
                        p.write(dict(name=name,default_code=sku,barcode=bar,lst_price=price,standard_price=cost,auris_brand=a['brand'],pos_categ_ids=[Command.set(cat.ids)],active=bool(a['active'])))
                        si=p.seller_ids.filtered(lambda x:x.partner_id==sup)[:1]
                        if si:si.write(dict(price=cost,sequence=0))
                        elif sup:e['product.supplierinfo'].create(dict(partner_id=sup.id,product_tmpl_id=p.product_tmpl_id.id,price=cost,sequence=0))
                        result=dict(id=p.id,sku=sku)
                    elif kind in ('receipt','receipt_new'):
                        if kind=='receipt_new':
                            purchase=T.search([('key','=',str(uuid.UUID(a['purchase_key']))),('kind','=','compras')])
                            check(purchase,'Primero sincronice la compra')
                            po=e['purchase.order'].search([('partner_ref','=',a['doc']),('partner_id.name','=',a['supplier']),('state','=','purchase')],limit=2)
                            check(len(po)==1,'Documento de compra no encontrado o ambiguo')
                            picks=po.picking_ids.filtered(lambda x:x.picking_type_code=='incoming' and x.state not in ('done','cancel'))
                            check(len(picks)==1,'Recepción no disponible o múltiple')
                            pick=picks[0]
                        else:pick=e['stock.picking'].browse(int(a['id'])).exists()
                        check(pick and pick.picking_type_code=='incoming' and pick.state not in ('done','cancel') and pick.picking_type_id.create_backorder!='never','Recepción ya procesada o no admite parcial')
                        moves=pick.move_ids.filtered(lambda m:m.state not in ('done','cancel'))
                        if kind=='receipt_new':
                            bysku={x['sku']:x for x in a['lines']}
                            check(all(m.product_id.default_code in bysku for m in moves),'Recepción cambió; actualice')
                            vals={m.id:dict(bysku[m.product_id.default_code],version=str(m.write_date)) for m in moves}
                        else:vals={int(x['id']):x for x in a['lines']}
                        check(set(vals)==set(moves.ids),'Recepción cambió; actualice')
                        total=0
                        for m in moves:
                            x=vals[m.id];n=float(x['qty'])
                            check(str(m.write_date)==x['version'] and m.product_id.tracking=='none' and math.isfinite(n) and 0<=n<=m.product_uom_qty and m.product_uom.compare(n,m.product_uom.round(n))==0,'Cantidad, lote o recepción cambió: '+m.product_id.name)
                            m.quantity=n;m.picked=True;total+=n
                        check(total>0,'Sin cantidades recibidas')
                        pick.with_context(skip_backorder=True).button_validate()
                        check(pick.state=='done','Requiere recepción detallada en Odoo')
                        result=dict(id=pick.id,name=pick.name,received=total)
                    elif kind=='partner':
                        partner=e['res.partner'].with_context(active_test=False).browse(int(a.get('id') or 0)).exists()
                        name=a['name'].strip();vat=a.get('vat','').strip()
                        check(name and (a.get('supplier') or a.get('customer')),'Nombre y tipo requeridos')
                        if partner:check(str(partner.write_date)==a['version'],'Contacto cambió; actualice')
                        if vat:check(not e['res.partner'].with_context(active_test=False).search([('vat','=',vat),('id','!=',partner.id or 0)],limit=1),'RUT duplicado')
                        vals=dict(name=name,vat=vat or False,phone=a.get('phone') or False,email=a.get('email') or False,supplier_rank=max(partner.supplier_rank,1) if a.get('supplier') else 0,customer_rank=max(partner.customer_rank,1) if a.get('customer') else 0,active=bool(a.get('active',True)))
                        if partner:partner.write(vals)
                        else:partner=e['res.partner'].create(vals)
                        result=dict(id=partner.id,name=partner.name)
                    elif kind=='rules':
                        rules=a['rules'];check(isinstance(rules,list) and len(rules)<=1000,'Reglas inválidas')
                        seen=set()
                        for r in rules:
                            k=(r['type'],r['value'].strip());n=float(r['margin'])
                            check(k[0] in ('sku','family','brand','supplier','general') and (k[1] or k[0]=='general') and k not in seen and math.isfinite(n) and 0<=n<=10000,'Regla duplicada o inválida')
                            seen.add(k)
                        e['ir.config_parameter'].sudo().set_param('auris.margin_rules',json.dumps(rules))
                        result=dict(count=len(rules))
                    else:raise UserError('Operación móvil no permitida')
                row=T.search([('key','=',key)])
                if row:row.payload=dict(row.payload,mobile_event=d,result=result)
                else:row=T.create(dict(key=key,kind='mobile_'+kind,seller=u.id,status='Confirmado',payload=dict(mobile_event=d,result=result)))
                return dict(number='AUR-'+str(row.id).zfill(6),result=result,status=row.status)
        if op=='mobile_catalog':
            products=self.operate('catalog')
            for item in products:
                item.pop('cost',None)
                p=P.browse(item['id'])
                taxes=p.taxes_id.filtered(lambda a:a.company_id==e.company)
                item['gross']=taxes.compute_all(p.lst_price,e.company.currency_id,1,product=p)['total_included']
            return dict(uid=u.id,name=u.name,products=products,cash=cash and any(m.is_cash_count and m.journal_id for m in cfg.payment_method_ids))
        if op=='mobile_sale':
            check(d['uid']==u.id,'Vuelva a la cuenta original')
            key=str(uuid.UUID(d['key']))
            previous=T.search([('key','=',key)])
            if previous:
                check(previous.kind=='venta' and previous.seller==u and previous.payload.get('mobile')==d,'Referencia en conflicto')
                return info(previous)
            with e.cr.savepoint():
                items=[]
                for i in d['items']:
                    p=P.browse(int(i['id'])).exists() if int(i['id'])>0 else P.search([('default_code','=',i.get('sku'))],limit=2)
                    check(len(p)==1,'Producto sin sincronizar: '+i.get('sku',''))
                    items.append(dict(i,id=p.id))
                v=self.operate('venta',dict(d,items=items))
                t=T.browse(v['id'])
                check(all(any(i['id']==x['id'] and e.company.currency_id.round(i.get('line_total',i['gross']*x['qty']))==x['total'] and i['price']==x['price'] for i in items) for x in t.payload['lines']),'Precio o IVA cambió. Revisar en caja')
                check(not d.get('paid'),'Confirme el pago mediante una operación de caja separada')
                t.payload=dict(t.payload,mobile=d)
                return info(t)
        if op=='tickets':
            return dict(admin=admin,cash=cash,methods=[dict(id=m.id,name=m.name,cash=bool(m.is_cash_count),bank=m.journal_id.type=='bank') for m in cfg.payment_method_ids if m.journal_id],rows=[info(t) for t in T.search([] if admin else [('kind','=','venta')],order='id desc')])
        if op=='catalog':
            out=[];reserved=held()
            for p in P.with_context(active_test=not admin).search([('available_in_pos','=',True),('sale_ok','=',True)],order='default_code'):
                m=p.sudo().orderpoint_ids.filtered(lambda a:a.location_id==loc)[:1]
                sup=p.sudo().seller_ids[:1]
                move=e['stock.move'].sudo().search([('product_id','=',p.id),('state','=','done')],order='date desc,id desc',limit=1)
                taxes=p.taxes_id.filtered(lambda a:a.company_id==e.company and a.active)
                calc=taxes.compute_all(p.lst_price,e.company.currency_id,1,product=p)
                purchase=p.supplier_taxes_id.filtered(lambda a:a.company_id==e.company and a.active) if admin else e['account.tax']
                fiscal=dict(net=calc['total_excluded'],gross=calc['total_included'],tax=calc['total_included']-calc['total_excluded'],sale_tax_configured=vat19(taxes,e.company,'sale'),tax_included=bool(taxes and taxes.price_include),sale_tax_labels=taxes.mapped('name'))
                if admin:
                    fiscal.update(description=p.description_sale or '',location_note=p.description_picking or '',unit_id=p.uom_id.id,has_photo=bool(p.image_128),supplier_id=sup.partner_id.id or False)
                    cost=p.standard_price
                    pc=purchase.compute_all(cost,e.company.currency_id,1,product=p)
                    profit=calc['total_excluded']-cost
                    fiscal.update(purchase_tax_configured=bool(purchase),purchase_tax_labels=purchase.mapped('name'),purchase_tax=pc['total_included']-pc['total_excluded'],purchase_gross=pc['total_included'],profit=profit,margin_pct=100*profit/calc['total_excluded'] if calc['total_excluded'] else None,markup_pct=100*profit/cost if cost else None)
                    default=e.company.account_sale_tax_id
                    if not taxes and default and default.amount_type=='percent' and not default.price_include:
                        simulated=default.compute_all(p.lst_price,e.company.currency_id,1,product=p)
                        fiscal.update(simulated_sale_tax=simulated['total_included']-simulated['total_excluded'],simulated_sale_gross=simulated['total_included'],simulated_sale_rate=default.amount)
                out.append(dict(**fiscal,reserved=reserved.get(p.id,0),available=p.with_context(location=loc.id).free_qty-reserved.get(p.id,0),id=p.id,name=p.name,sku=p.default_code or '',bar=p.barcode or '',brand=p.auris_brand or 'SIN MARCA',supplier=sup.partner_id.name or 'SIN PROVEEDOR',family=', '.join(p.pos_categ_ids.mapped('name')) or p.categ_id.name,stock=p.with_context(location=loc.id).qty_available,minimum=m.product_min_qty if m else None,target=m.product_max_qty if m else None,reorder_qty=max(0,m.product_max_qty-p.with_context(location=loc.id).qty_available) if m and p.with_context(location=loc.id).qty_available<=m.product_min_qty else 0,price=p.lst_price,cost=p.standard_price if admin else None,created=str(p.create_date),active=p.active,unit=p.uom_id.with_context(lang='es_CL').name,last=(move.reference or '')+' '+str(move.date) if move else '—'))
            return out
        if op in ('pay','cancel'):
            check(cash,'Requiere responsable de caja')
            e.cr.execute('SELECT id FROM auris_ticket WHERE id=%s FOR UPDATE',[int(d['id'])])
            t=T.browse(int(d['id'])).exists()
            check(t and t.kind=='venta' and t.status=='Pendiente de pago','Voucher ya procesado')
            if op=='cancel':
                t.write(dict(status='Anulado',cashier=u.id))
                return info(t)
        else:
            k=str(uuid.UUID(d['key']))
            old=T.search([('key','=',k)])
            if old:
                check(old.seller==u and old.kind==op,'Identificador utilizado')
                return info(old)
        if op in ('venta','pay'):
            lines=[]
            items=d['items'] if op=='venta' else t.payload['lines']
            check(0<len(items)<=500 and len(set(x['id'] for x in items))==len(items),'Carrito inválido')
            for x in sorted(items,key=lambda a:a['id']):
                p=P.browse(int(x['id'])).exists()
                n=float(x['qty'])
                check(p and p.active and p.available_in_pos and p.sale_ok and math.isfinite(n) and n>0 and p.uom_id.compare(n,p.uom_id.round(n))==0,'Producto o cantidad inválida')
                e.cr.execute('UPDATE product_product SET write_date=write_date WHERE id=%s',[p.id])
                e.cr.execute('SELECT id FROM stock_quant WHERE product_id=%s AND location_id=%s FOR UPDATE',[p.id,loc.id])
                check(p.with_context(location=loc.id).free_qty-held(t.id if op=='pay' else 0).get(p.id,0)>=n,'Stock insuficiente: '+p.name)
                taxes=p.taxes_id.filtered(lambda a:a.company_id==e.company)
                price=next((z['price'] for z in t.payload['lines'] if z['id']==p.id),p.lst_price) if op=='pay' and t.payload.get('approved_price') else p.lst_price
                check(vat19(taxes,e.company,'sale'),'Producto sin IVA 19%: '+p.display_name)
                calc=taxes.compute_all(price,e.company.currency_id,n,product=p)
                lines.append(dict(id=p.id,qty=n,sku=p.default_code,name=p.name,price=price,net=calc['total_excluded'],total=calc['total_included'],taxes=taxes.ids))
            data=dict(lines=lines,total=sum(x['total'] for x in lines),net=sum(x['net'] for x in lines))
            if op=='venta':
                return info(T.create(dict(key=k,kind=op,payload=data,seller=u.id)))
            check(lines==items,'Precios o impuestos cambiaron. Anule y vuelva a emitir.')
            parts=d.get('parts') or [dict(method=d['method'],amount=data['total'])]
            verification=d.get('verification') or {}
            check(isinstance(verification,dict) and verification.get('confirmed') is True,'Confirme manualmente que recibió el pago')
            payments=[]
            for part in parts:
                method=cfg.payment_method_ids.filtered(lambda m:m.id==int(part['method']) and m.journal_id)
                amount=float(part['amount'])
                check(method and math.isfinite(amount) and amount>0 and amount==round(amount),'Importe CLP inválido')
                payments.append((method,amount))
            check(payments and sum(a for m,a in payments)==data['total'],'El pago no cuadra con el total')
            bank=any(m.journal_id.type=='bank' for m,a in payments)
            channel=verification.get('channel','')
            reference=str(verification.get('reference') or '').strip().upper()
            check(not bank or channel in ('card','transfer'),'Indique tarjeta o transferencia bancaria')
            check(not bank or channel!='transfer' or 3<=len(reference)<=120,'Referencia bancaria obligatoria (3 a 120 caracteres)')
            check(bank or channel in ('','cash'),'Medio de verificación inconsistente')
            if bank and channel=='transfer':
                e.cr.execute("SELECT pg_advisory_xact_lock(7720313)")
                e.cr.execute("SELECT id FROM auris_ticket WHERE kind='venta' AND status='Pagado' AND payload->'payment_verification'->>'channel'='transfer' AND payload->'payment_verification'->>'reference'=%s LIMIT 1",[reference])
                check(not e.cr.fetchone(),'Referencia bancaria ya registrada')
            else:reference=''
            proof=dict(confirmed=True,channel=channel if bank else 'cash',reference=reference,by=u.name,uid=u.id,date=str(fields.Datetime.now()),parts=[dict(method=m.id,amount=a) for m,a in payments])
            session=cfg.current_session_id
            check(method and session.state=='opened','Verifique caja abierta y medio de pago')
            ref,num=cfg._get_next_order_refs()
            order=e['pos.order'].create(dict(session_id=session.id,user_id=t.seller.id,pos_reference=ref,company_id=e.company.id,amount_tax=data['total']-data['net'],amount_total=data['total'],amount_paid=0,amount_return=0,lines=[Command.create(dict(product_id=x['id'],qty=x['qty'],price_unit=x['price'],price_subtotal=x['net'],price_subtotal_incl=x['total'],tax_ids=[Command.set(x['taxes'])])) for x in lines]))
            for method,amount in payments: order.add_payment(dict(pos_order_id=order.id,payment_method_id=method.id,amount=amount,payment_date=fields.Datetime.now()))
            order._process_saved_order(False)
            check(order.state=='paid' and all(m.state=='done' for m in order.picking_ids) and order.picking_ids,'No se completó el movimiento')
            t.write(dict(status='Pagado',order=order.id,cashier=u.id,payload=dict(data,**{k:t.payload[k] for k in ('mobile','approved_price','fiscal_migration') if k in t.payload},payment_verification=proof,method=' + '.join('%s $%d'%('Transferencia bancaria' if m.journal_id.type=='bank' and channel=='transfer' else m.name,a) for m,a in payments))))
            return info(t)
        check(admin,'Solo administrador')
        if op=='adjust':
            p=P.browse(int(d['id']))
            n=float(d['count'])
            check(n>=0 and math.isfinite(n) and d['reason'].strip(),'Falta motivo o conteo')
            q=e['stock.quant'].with_context(inventory_mode=True).search([('location_id','=',loc.id),('product_id','=',p.id)])
            check(len(q)<=1 and p.tracking=='none','Use el ajuste detallado por lote')
            if not q:q=e['stock.quant'].with_context(inventory_mode=True).create(dict(product_id=p.id,location_id=loc.id))
            e.cr.execute('SELECT id FROM stock_quant WHERE id=%s FOR UPDATE',[q.id])
            check(q.quantity==float(d['before']),'Stock cambió. Repita conteo')
            q.inventory_quantity=n
            q.with_context(inventory_name=d['reason']).action_apply_inventory()
            check(q.quantity==n,'Ajuste pendiente de revisión')
        elif op=='minimum':
            n=float(d['minimum'])
            check(math.isfinite(n) and n>=0,'Mínimo inválido')
            p=P.browse(int(d['id']))
            m=p.orderpoint_ids.filtered(lambda a:a.location_id==loc)[:1]
            check(not m or m.trigger=='manual','Revisar regla automática existente')
            if not m:m=e['stock.warehouse.orderpoint'].create(dict(product_id=p.id,location_id=loc.id,trigger='manual'))
            m.write(dict(product_min_qty=n,product_max_qty=max(n,m.product_max_qty)))
        else:raise UserError('Operación inválida')
        return info(T.create(dict(key=k,kind=op,payload=d,seller=u.id,status='Confirmado')))

    @api.model
    def batch(self,kind,raw='',commit=False,key=''):
        import io,csv,base64,openpyxl,zipfile,datetime,collections,hashlib
        e=self.env
        check(e.user.has_group('base.group_system'),'Solo administrador')
        check(kind in ['productos','compras'],'Tipo inválido')
        buy=kind=='compras'
        cols=['SKU','Codigo','Descripcion','Cantidad','Proveedor','CostoNeto','IVACompra']+(['Documento','Fecha','Observaciones','CostoBruto','Subtotal','Impuesto','Total'] if buy else ['Familia','Marca','Margen','IVAVenta','CostoBruto','PrecioNeto','PrecioFinal'])
        if not raw:
            wb=openpyxl.Workbook()
            sh=wb.active
            sh.append(cols)
            for j,c in enumerate(cols):
                col=chr(65+j)
                sh.column_dimensions[col].width=24
                if j in [0,1,4,7]: sh.column_dimensions[col].number_format='@'
            sh.freeze_panes='A2'
            b=io.BytesIO();wb.save(b)
            return base64.b64encode(b.getvalue()).decode()
        check(len(raw)<8000000,'Archivo demasiado grande')
        data=base64.b64decode(raw)
        if data.startswith(b'PK'):
            check(sum(z.file_size for z in zipfile.ZipFile(io.BytesIO(data)).infolist())<40000000,'Archivo demasiado grande')
            sheet=openpyxl.load_workbook(io.BytesIO(data),read_only=True,keep_links=False).active
            rows=list(sheet.iter_rows(max_col=len(cols),max_row=min(sheet.max_row or 5002,5002),values_only=True))
        else:
            s=data.decode('utf-8-sig')
            rows=list(csv.reader(io.StringIO(s),delimiter=';' if ';' in s.splitlines()[0] else ','))
        check(rows and list(rows[0])==cols and 1<len(rows)<=5001,'Use la plantilla, máximo 5000 filas')
        rows=[(i,[str(v).strip() if v!=None else '' for v in row]) for i,row in enumerate(rows[1:],2) if any(v!=None and v!='' for v in row)]
        check(rows and all(len(r)==len(cols) for i,r in rows),'Columnas incorrectas o sin filas')
        P=e['product.product'].with_context(active_test=False)
        T=self.sudo()
        digest=hashlib.sha256(data).hexdigest()
        if commit:
            key=str(uuid.UUID(key))
            e.cr.execute('SELECT pg_advisory_xact_lock(7720311)')
            check(not T.search([('key','=',key)]),'Lote ya procesado')
        counts=collections.Counter((r[0].upper(),r[4],r[7]) if buy else r[0].upper() for i,r in rows)
        bars=collections.Counter(r[1] for i,r in rows)
        report=[];valid=[];orders={}
        for i,r in rows:
            sku,bar,name,n,partner,cost,tax=r[:7]
            err=[]
            if any(x.startswith('=') for x in r):err.append('Reemplace fórmulas por valores validados')
            if not sku or not bar or not name:err.append('Falta SKU, código o descripción')
            if counts[(sku.upper(),partner,r[7]) if buy else sku.upper()]>1 or (not buy and bars[bar]>1):err.append('Duplicado en archivo')
            p=P.search([('default_code','=',sku)],limit=2)
            b=P.search([('barcode','=',bar)],limit=2)
            if buy and (len(p)!=1 or p!=b or not p.active):err.append('SKU o código inconsistente')
            if not buy and (p or b):err.append('Duplicado en catálogo')
            rule=e['product.supplierinfo'].search([('product_code','=',sku),('currency_id','=',e.company.currency_id.id)],limit=2)
            if len(rule)==1 and (not partner or partner==rule.partner_id.name):
                partner=rule.partner_id.name
                cost=cost or str(rule.price)
            sup=e['res.partner'].search([('name','=',partner),('supplier_rank','>',0)],limit=2)
            if len(sup)!=1:err.append('Proveedor faltante o ambiguo')
            def val(x,label,low=0,high=1e12):
                try:
                    v=float(x.replace(',','.'))
                    if math.isfinite(v) and low<=v<=high:return v
                except ValueError:pass
                err.append('Falta o es inválido '+label)
                return 0
            n=val(n,'cantidad',0.000001 if buy else 0)
            cost=val(cost,'costo neto',0.000001)
            def iva(x,typ):
                default=e.company.account_purchase_tax_id if typ=='purchase' else e.company.account_sale_tax_id
                rate=val(x,'IVA',0,100) if x else None
                tx=default if not x or (default and default.amount_type=='percent' and not default.price_include and default.amount==rate) else e['account.tax'].search([('company_id','=',e.company.id),('type_tax_use','=',typ),('amount_type','=','percent'),('price_include','=',False),('amount','=',rate)],limit=2)
                if len(tx)!=1 or tx.amount_type!='percent' or tx.price_include:
                    err.append('Configure IVA único sobre neto: '+typ)
                    return False,0
                return tx.id,tx.amount
            tid,rate=iva(tax,'purchase')
            gross=cost*(1+rate/100)
            if buy:
                doc,dt,note=r[7:10]
                try:dt=datetime.date.fromisoformat(dt.split(' ')[0])
                except ValueError:err.append('Fecha AAAA-MM-DD')
                if not doc or (len(sup)==1 and e['purchase.order'].search_count([('partner_id','=',sup.id),('partner_ref','=',doc)])):err.append('Documento faltante o duplicado')
                expected=[gross,n*cost,n*cost*rate/100,n*gross]
            else:
                family,brand,margin,st=r[7:11]
                cat=e['pos.category'].search([('name','=',family)],limit=2)
                if len(cat)!=1 or not brand:err.append('Falta familia válida o marca')
                saleid,srate=iva(st,'sale')
                if rate!=19 or srate!=19:err.append('IVA de compra y venta del 19% obligatorio')
                if not margin:
                    rules=__import__('json').loads(e['ir.config_parameter'].sudo().get_param('auris.margin_rules','[]'))
                    values={'sku':sku,'family':family,'brand':brand,'supplier':partner,'general':''}
                    for typ in ('sku','family','brand','supplier','general'):
                        found=[r for r in rules if r['type']==typ and (typ=='general' or r['value']==values[typ])]
                        if found:
                            margin=str(found[0]['margin']);break
                margin=val(margin,'recargo sobre costo',0,10000)
                net=cost*(1+margin/100)
                expected=[gross,net,net*(1+srate/100)]
            for x,v in zip(r[-len(expected):],expected):
                if x and abs(val(x,'importe')-v)>0.5:err.append('Importe no coincide')
            report.append(dict(row=i,sku=sku,name=name,n=n,net=n*cost,iva=n*cost*rate/100,total=n*gross,errors=err,values=expected))
            if err:continue
            if buy:
                order=orders.setdefault((sup.id,doc),dict(partner_id=sup.id,partner_ref=doc,date_order=str(dt)+' 12:00:00',order_line=[]))
                check(order['date_order'].startswith(str(dt)),'Fechas distintas en documento')
                order['order_line'].append(Command.create(dict(product_id=p.id,name=name+' '+note,product_qty=n,product_uom_id=p.uom_id.id,price_unit=cost,tax_ids=[Command.set([tid])],date_planned=fields.Datetime.now())))
            else:valid.append((dict(name=name,default_code=sku,barcode=bar,is_storable=True,available_in_pos=True,auris_brand=brand,pos_categ_ids=[Command.set([cat.id])],standard_price=cost,list_price=net,taxes_id=[Command.set([saleid])],supplier_taxes_id=[Command.set([tid])]),sup.id,n))
        if commit:
            check(not any(x['errors'] for x in report),'Corrija el archivo y valide de nuevo')
            for vals,sid,n in valid:
                p=P.create(vals)
                loc=e['pos.config'].browse(1).picking_type_id.default_location_src_id
                configure(e,p,loc,n)
                e['product.supplierinfo'].create(dict(partner_id=sid,product_tmpl_id=p.product_tmpl_id.id,price=p.standard_price))
                if n:
                    q=e['stock.quant'].with_context(inventory_mode=True).create(dict(product_id=p.id,location_id=e['pos.config'].browse(1).picking_type_id.default_location_src_id.id,inventory_quantity=n))
                    q.action_apply_inventory()
                    check(q.quantity==n,'Stock inicial no confirmado')
            for vals in orders.values():
                po=e['purchase.order'].create(vals)
                po.button_confirm()
            T.create(dict(key=key,seller=e.uid,kind=kind,status='Registrado',payload=dict(hash=digest,rows=len(report))))
        return report

    @api.model
    def report(self,kind):
        e=self.env
        check(e.user.has_group('base.group_system'),'Solo administrador')
        out=[]
        def row(p,dt,ref,n,net,amount,sup=None,cost=None):
            out.append(dict(fecha=str(dt),referencia=ref,sku=p.default_code or '',producto=p.name,marca=p.auris_brand or 'SIN MARCA',familia=', '.join(p.pos_categ_ids.mapped('name')) or p.categ_id.name,proveedor=sup or p.seller_ids[:1].partner_id.name or 'SIN PROVEEDOR',cantidad=n,neto=net,iva=amount-net,total=amount,costo=cost,utilidad=net-cost if cost is not None else None))
        if kind=='compras':
            for l in e['purchase.order.line'].search([('order_id.state','=','purchase'),('product_id','!=',False)],order='id desc'):
                o=l.order_id
                row(l.product_id,o.date_order,o.name,l.product_qty,l.price_subtotal,l.price_total,o.partner_id.name)
        elif kind=='movimientos':
            for m in e['stock.move'].search([('state','=','done')],order='date desc'):
                row(m.product_id,m.date,m.reference,m.quantity*(-1 if m.location_id.usage=='internal' else 1),0,0)
        elif kind=='ventas':
            for l in e['pos.order.line'].search([('order_id.state','in',['paid','done','invoiced']),('order_id.config_id','=',1)],order='id desc'):
                row(l.product_id,l.order_id.date_order,l.order_id.pos_reference,l.qty,l.price_subtotal,l.price_subtotal_incl,cost=l.total_cost if l.is_total_cost_computed else None)
        return out

class Pos(models.Model):
    _inherit='pos.order'
    @api.model_create_multi
    def create(self,vals_list):
        if self.env.user.login=='demo' and not self.env.su:
            raise UserError('Genere el voucher desde AURIS. Solo caja puede confirmar el pago.')
        return super().create(vals_list)
