"""Fixed reference capacity; never recalculated from sales."""
from decimal import Decimal, ROUND_CEILING
from odoo.exceptions import UserError
def levels(product,stock):
    target=max(0,float(stock))
    # Whole commercial packages; fractional mass, length and volume use UoM precision.
    fractional=product.uom_id.name.lower() in ('kg','g','m','mm','m²','l','ml','tonelada')
    step=Decimal(str(product.uom_id.rounding if fractional else 1))
    minimum=min(target,float((Decimal(str(target))*Decimal('.2')/step).to_integral_value(rounding=ROUND_CEILING)*step))
    return minimum,target
def configure(env,product,loc,stock):
    low,high=levels(product,stock)
    O=env['stock.warehouse.orderpoint'].with_context(active_test=False)
    rules=O.search([('product_id','=',product.id),('location_id','=',loc.id)])
    if len(rules)>1 or any(r.trigger!='manual' for r in rules):
        raise UserError('Revise reglas existentes de '+product.display_name)
    vals=dict(product_min_qty=low,product_max_qty=high)
    if rules:rules.write(dict(vals,active=True))
    else:O.create(dict(vals,product_id=product.id,location_id=loc.id,trigger='manual'))
    return low,high
def migrate(env):
    loc=env['pos.config'].browse(1).picking_type_id.default_location_src_id
    P=env['product.product'].with_context(active_test=False)
    products=P.search([('available_in_pos','=',True),('sale_ok','=',True)])
    param=env['ir.config_parameter'].sudo()
    if param.get_param('auris.replenish067_initialized')=='1':return {'already':True}
    for p in products:configure(env,p,loc,p.with_context(location=loc.id).qty_available)
    param.set_param('auris.replenish067_initialized','1')
    return {'products':len(products)}
