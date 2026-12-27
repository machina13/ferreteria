# Despliegue de referencia

Esta guía se orienta a una instalación nueva y de prueba. No contiene las credenciales ni la base de datos de ningún comercio.

## Servidor

Requisitos: Docker Compose, almacenamiento persistente, DNS/hostname para el servicio y certificado TLS de confianza.

Desde la raíz del repositorio:

```bash
cd deploy
cp .env.example .env
cp odoo.conf.example odoo.conf
chmod 600 .env odoo.conf
# Editar .env: contraseña PostgreSQL aleatoria y fuerte.
# Editar odoo.conf: contraseña maestra Odoo aleatoria y fuerte.
# Proporcionar un certificado y su clave en tls/cert.pem y tls/key.pem.
docker compose config --quiet
docker compose up -d db
docker compose run --rm web odoo -d ferreteria -i point_of_sale,purchase_stock,auris --without-demo=all --stop-after-init
docker compose up -d
```

El puerto de escucha está restringido por defecto a loopback. Para habilitar acceso LAN, configura AURIS_BIND con la IP del servidor, aplica reglas de firewall y usa TLS. Para acceso externo se recomienda VPN o un reverse proxy/túnel autenticado correctamente, no abrir PostgreSQL al exterior. No se incluye configuración ni credenciales de Cloudflare. Configura el usuario administrador mediante mecanismos oficiales de Odoo y cambia cualquier contraseña inicial **antes** de exponer el servicio en red.

La versión actual del módulo supone un único POS con ID interno 1. En una base nueva, comprueba el ID, la compañía, el almacén, las categorías, moneda e impuestos, métodos de pago y sesión de caja. Si el ID es distinto, adapta las referencias de `pos.config` y `config_id` en el módulo antes de operar. No utilizarlo en multi-compañía sin revisar este alcance.

Importa los productos ficticios de `demo/productos.tsv` o utiliza las plantillas de `web/portal/`. Configura los usuarios manualmente en Odoo; no hay ninguna contraseña de demostración predefinida en el repositorio.

- Vendedor: usuario interno y grupo de usuario POS.
- Caja: responsable POS.
- Administración: administrador autorizado.

## Android

Instala JDK 17, Android SDK 35 y Build Tools 35.0.0. El identificador es `cl.ferreteria.pos`, Android 7.0+.

Propiedades Gradle opcionales de compilación:

| Propiedad | Significado |
|---|---|
| aurisLocalUrl | Origen HTTPS del servidor en LAN, incluido puerto si corresponde. |
| aurisPublicUrl | Origen HTTPS público. |
| aurisCloudflareAlias | URL HTTPS de alias que redirige a un dominio trycloudflare.com. Vacío por defecto: se usa el origen público directamente. |
| aurisApkUrl | URL HTTPS de descarga de la versión publicada. |

El modo local exige TLS válido. Con CA privada, añade su certificado **público** a `android/app/src/main/res/raw/local_ca.crt` y un domain-config en `res/xml/network.xml` restringido al hostname LAN correspondiente. No subas el certificado privado ni deshabilites la verificación de certificado. Se recomienda usar una CA de confianza del sistema.

Firma el APK de distribución con tu propia clave, resguardada fuera del repo. Para entregar actualizaciones compatibles debes conservar el applicationId y la misma clave de firma con un versionCode creciente. No desinstales una APK con operaciones pendientes.

Para publicar descargas en el portal, copia tu APK firmado en `web/portal/descargas/Auris.apk`, y genera `version.json` desde el ejemplo con versión, tamaño, SHA-256 y URL pública. Los binarios y las claves no se versionan.
