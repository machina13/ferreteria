# Perfiles AURIS

- Administrador: grupo Odoo `base.group_system`. Gestión integral y usuarios.
- Vendedor–Cajero: usuario interno con el grupo `point_of_sale.group_pos_manager`. Ventas, vouchers, confirmación de pagos, caja y entregas. Sin administración del sistema AURIS.
- La migración del módulo 19.0.1.1.0 conserva las cuentas y agrega el grupo de caja a vendedores existentes. No cambia contraseñas. Los usuarios sin uno de los perfiles admitidos no tienen acceso a la API de AURIS.
- Administración de usuarios: menú Usuarios y perfiles, disponible para el administrador, abre la gestión nativa de Odoo; al crear operadores asignar Punto de venta: Administrador (no Administrador del sistema).
- El grupo de caja conserva sus permisos nativos de Odoo, que pueden incluir gestión del POS. No equivale a administración global.
- Android: sincronizar en línea tras el despliegue para renovar el perfil almacenado localmente.
- Despliegue mediante CI/CD, QA sobre copia aislada y aprobación del cambio de backend conforme al procedimiento existente.
