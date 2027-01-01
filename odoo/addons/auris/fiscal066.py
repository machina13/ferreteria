"""Política IVA para el catálogo de ferretería chileno."""
from odoo import Command
from odoo.exceptions import UserError

def require(v,msg):
    if not v: raise UserError(msg)

def vat19(taxes,company,kind):
    ts=taxes.filtered(lambda t:t.company_id==company and t.active)
    return len(ts)==1 and ts.amount_type=='percent' and ts.amount==19 and ts.type_tax_use==kind

def regularize(env):
    """Conserva precios publicados y vouchers pendientes; no modifica ventas pagadas."""
    company=env.company
    sale=company.account_sale_tax_id
    purchase=company.account_purchase_tax_id
    require(vat19(sale,company,'sale') and vat19(purchase,company,'purchase') and not sale.price_include and not purchase.price_include,'Configure IVA general 19% sobre neto')
    P=env['product.product'].with_context(active_test=False)
    products=P.search([('available_in_pos','=',True),('sale_ok','=',True)])
    missing=products.filtered(lambda p:not vat19(p.taxes_id,company,'sale'))
    # Only the legacy zero-tax records are migrated automatically.
    require(all(not p.taxes_id.filtered(lambda t:t.company_id==company and t.active) for p in missing),'Hay impuestos distintos de IVA 19%; revise antes de migrar')
    included=env['account.tax'].search([('company_id','=',company.id),('type_tax_use','=','sale'),('name','=','IVA 19% incluido AURIS')],limit=2)
    require(len(included)<=1,'Impuesto incluido ambiguo')
    if missing and not included:
        included=sale.copy({'name':'IVA 19% incluido AURIS','price_include_override':'tax_included','description':'IVA 19% incluido AURIS'})
    if missing:require(vat19(included,company,'sale') and included.price_include,'IVA incluido inválido')
    prices={p.id:p.lst_price for p in missing}
    for p in products:
        vals={}
        if p in missing:vals['taxes_id']=[Command.set((p.taxes_id.filtered(lambda t:t.company_id!=company)|included).ids)]
        if not vat19(p.supplier_taxes_id,company,'purchase'):vals['supplier_taxes_id']=[Command.set((p.supplier_taxes_id.filtered(lambda t:t.company_id!=company)|purchase).ids)]
        if vals:p.product_tmpl_id.write(vals)
        if p.id in prices:
            calc=included.compute_all(p.lst_price,company.currency_id,1,product=p)
            require(calc['total_included']==company.currency_id.round(prices[p.id]),'Precio final cambió: '+p.default_code)
    T=env['auris.ticket'].sudo()
    updated=0
    for t in T.search([('kind','=','venta'),('status','=','Pendiente de pago')]):
        d=t.payload;lines=[];changed=False
        for x in d['lines']:
            if x['id'] not in prices:lines.append(x);continue
            p=P.browse(x['id'])
            calc=included.compute_all(x['price'],company.currency_id,x['qty'],product=p)
            require(calc['total_included']==x['total'],'Voucher con importe diferente: '+str(t.id))
            lines.append(dict(x,net=calc['total_excluded'],taxes=included.ids));changed=True
        if changed:
            # Preserve original lines and monetary total; checkout uses frozen price.
            original=dict(lines=d['lines'],net=d['net'],total=d['total'])
            t.payload=dict(d,lines=lines,net=sum(x['net'] for x in lines),fiscal_migration=original,approved_price={'by':env.user.name,'reason':'Desglose IVA incluido, total original conservado'})
            updated+=1
    require(all(vat19(p.taxes_id,company,'sale') and vat19(p.supplier_taxes_id,company,'purchase') for p in products),'Catálogo con IVA pendiente')
    return dict(products=len(products),regularized=len(missing),pending_vouchers=updated)
