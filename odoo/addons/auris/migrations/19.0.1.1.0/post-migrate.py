"""Unifica el perfil de vendedor con el de caja, conservando las cuentas."""
from odoo import api, Command, SUPERUSER_ID

def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    seller = env.ref('point_of_sale.group_pos_user')
    cashier = env.ref('point_of_sale.group_pos_manager')
    users = env['res.users'].with_context(active_test=False).search([
        ('share', '=', False), ('group_ids', 'in', [seller.id])
    ])
    for user in users:
        if not user.has_group('base.group_system') and not user.has_group('point_of_sale.group_pos_manager'):
            user.write({'group_ids': [Command.link(cashier.id)]})
