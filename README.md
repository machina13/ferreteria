# Ferretería — AURIS POS con Odoo Community

Sistema de punto de venta e inventario para una ferretería, con portal web en español y aplicación Android v0.6.11. El servidor central usa Odoo Community 19 y PostgreSQL; la caja móvil trabaja aun cuando el servidor está apagado.

## Funcionalidades

- Actualizaciones: la APK consulta el manifiesto OTA y avisa cuando hay una versión nueva; la instalación conserva la verificación de firma y checksum. El portal web comprueba cada minuto si se publicó un build nuevo y ofrece recargar sin forzar la salida durante una venta.

- Venta, búsqueda por SKU/código de barras, consulta de stock y precio.
- Emisión, cobro y entrega de vouchers; registro de operaciones por usuario.
- Catálogo, compras, recepciones, inventario, márgenes y reportes según rol.
- Android: modo automático ante la pérdida de conexión y **modo offline manual**, incluso con Internet disponible.
- Cola local SQLite, identificación UUID, sesión local autorizada (7 días), sin clave adicional, recuperación después de cerrar la app, sincronización al reconectar y protección contra duplicados.
- Comprobante interno, exportaciones CSV/XLSX, PDF e impresión ESC/POS compatible.
- Comunicación HTTPS: red local o acceso remoto (dominio propio o alias Cloudflare).

## Estructura

| Directorio | Contenido |
|---|---|
| `android/` | Proyecto Android Studio, Java, recursos web embebidos y Gradle Wrapper. |
| `odoo/addons/auris/` | Módulo Odoo 19: API, tickets, inventario y sincronización. |
| `web/portal/` | Portal web responsivo y plantillas de importación. |
| `deploy/` | Ejemplo de Docker Compose, PostgreSQL, Odoo y Nginx HTTPS. |
| `demo/` | Catálogo ficticio de ejemplo. |
| `qa/` | Pruebas de lógica offline, modelo Odoo e impresión. |
| `docs/` | Guías de despliegue, funcionamiento offline y validaciones. |

## Instalación rápida

1. Instala Docker y Docker Compose. Prepara la configuración en `deploy/` siguiendo [la guía de despliegue](docs/instalacion.md).
2. Instala el complemento `auris` en Odoo 19, configura un punto de venta y crea cuentas con los roles correspondientes.
3. Abre `android/` en Android Studio con JDK 17, SDK 35 y Build Tools 35.0.0. Compila con las URLs de tu propia instalación:

```bash
cd android
./gradlew assembleDebug \
  -PaurisLocalUrl=https://odoo-lan.example.com:8098/ \
  -PaurisPublicUrl=https://odoo.example.com/ \
  -PaurisApkUrl=https://odoo.example.com/Auris.apk
```

Configura un certificado TLS válido para los dominios elegidos. Si utilizas una CA local privada, incorpora exclusivamente su certificado público como se explica en la guía; no se deshabilita la validación TLS.

## Pruebas

```bash
node qa/offline-manual.cjs
```

La prueba usa un servidor simulado y datos ficticios. Los scripts Odoo deben ejecutarse únicamente en una base de QA aislada. Consulta [resultados y límites](docs/qa.md).

Este repositorio no incluye contraseñas, claves de firma, certificados privados, bases de datos del comercio ni URLs/IPs de despliegue personales. La APK de producción se distribuye por separado y conserva su firma original. Los builds de desarrollo generados aquí no reemplazan una APK de producción con otra clave.

El módulo Odoo declara LGPL-3. Los componentes de terceros conservan sus avisos; no se ha añadido una licencia general nueva para el código propio de Android/portal.

### QA 0.6.11
- APK `versionCode=17`, versión `0.6.11`; el manifiesto de producción `web/portal/descargas/version.json` debe generarse con SHA-256 y tamaño reales de la APK firmada. `version.json.example` es solo plantilla y no habilita OTA por sí sola.
- Portal web: cada publicación debe actualizar `meta[name=auris-build]` en `web/portal/index.html`; la página compara ese marcador con el HTML servido y ofrece recarga cuando cambia. Nginx sirve los recursos con `Cache-Control: no-cache`.

### QA 0.6.7
- Reposición manual: stock físico al momento de inicializar = objetivo 100%, mínimo 20% redondeado hacia arriba según unidad. No disminuye con las ventas. Comprar la diferencia y validar recepción.
- Pago: voucher pendiente reserva disponibilidad por 15 minutos, no mueve stock físico. La caja confirma el pago recibido; transferencia requiere referencia única, se registra en el diario Banco existente. No se consulta el banco automáticamente. Entrega no vuelve a descontar.
- Ejecutar `qa/payment067.py` mediante Odoo shell en laboratorio (revierte ventas, compras y ajustes de prueba), y `node qa/offline-manual.cjs` para pruebas de persistencia y sincronización.
- Actualizar todos los clientes a 0.6.7 antes de confirmar nuevos pagos; los pagos antiguos en cola sin confirmación estructurada requieren revisión.
