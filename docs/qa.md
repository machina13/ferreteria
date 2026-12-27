# Validaciones de la versión 0.5.0

## Pruebas anteriores sobre la APK de producción

- Compilación de release, instalación Android 15, mismo identificador y firma de 0.4.0 a 0.5.0.
- Con Internet activo: conexión pública a Odoo, activación manual, bloqueo nativo del RPC y pausa de sincronización.
- Venta de prueba sin conexión (voucher, pago, entrega), stock local de 7 a 6 unidades, tres operaciones en SQLite.
- Cierre forzado y arranque: persistencia de modo manual, PIN y UUID exactos.
- Retorno a conexión pública comprobado con cola vacía. Reenvío de tres operaciones comprobado con servidor simulado para no modificar ventas reales.
- Prueba Odoo 0.4: reproducción de eventos con protección contra duplicados y rollback. No se incorporaron ventas QA a la base en uso.

## Pruebas reproducibles

```bash
node qa/offline-manual.cjs
mkdir -p /tmp/auris-escpos-qa
javac -d /tmp/auris-escpos-qa android/app/src/main/java/cl/ferreteria/pos/EscPos.java qa/EscPosQA.java
java -cp /tmp/auris-escpos-qa cl.ferreteria.pos.EscPosQA
```

La prueba `qa/qa.py` se ejecuta en un shell Odoo 19 de una base desechable con catálogo, usuario vendedor demo, POS ID 1, sesión abierta y medios de pago configurados. Revisar su precondición y su rollback antes de ejecutarla. Nunca usar contra producción.

La edición pública sustituye las URLs de la instalación original por propiedades Gradle y un TLS de confianza configurable. No incluye su clave de firma ni la APK original. Debe validarse la instalación y los certificados elegidos por cada comercio. Quedan pendientes la validación física de cámaras e impresoras, escenarios de concurrencia y certificación fiscal.

Edición pública: compilación Gradle assembleDebug sin red completada; validaciones Node.js de modo manual y prueba Java ESC/POS aprobadas. Docker Compose validado sintácticamente; no se desplegó una base nueva desde este ejemplo.
