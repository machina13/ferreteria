# Operación offline en Android

1. Inicia sesión en Odoo con una cuenta autorizada, sincroniza catálogo y crea un PIN de contingencia. El teléfono debe tener bloqueo de pantalla.
2. En Inicio, presiona **Activar modo offline** o elige **Offline manual** en Conexión a Odoo. La app indica que la sincronización está pausada, aun con Internet encendido.
3. Los vouchers, pagos y entregas autorizados se registran en SQLite con UUID; el stock es una proyección local hasta reconciliar.
4. El modo y las operaciones pendientes sobreviven al cierre y al reinicio. Desbloquea con PIN cuando corresponda.
5. Presiona **Volver a conexión y sincronizar**. Se restaura el modo Internet o LAN utilizado previamente; el servidor comprueba claves, permisos, stock y precios. Los conflictos quedan pendientes para revisión.
6. Si la red cae automáticamente, la app también puede continuar con datos previamente sincronizados. La autorización de contingencia se debe renovar cada siete días.

El servidor Odoo centraliza los datos, no se comparte SQLite entre teléfonos. No se garantiza que el inventario proyectado en varios teléfonos concurrentes coincida mientras están aislados; resolver conflictos antes de confirmar nuevas ventas. Sin conexión no se autorizan pagos bancarios: se registra únicamente un cobro efectivamente recibido. Los vouchers son internos, no documentos tributarios SII.

No borres datos de la app ni desinstales si hay operaciones pendientes.
