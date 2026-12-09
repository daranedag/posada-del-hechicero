# Compras online — Posada del Hechicero

## Flujo funcional

1. Un visitante agrega productos de los catálogos internos o singles Pokémon al carro. Solo se pueden comprar productos publicados con precio positivo y stock conocido. Preventas, productos por encargo, stock desconocido y Marketplace Scry siguen por consulta.
2. En `/carro` el cliente modifica cantidades, revisa precios actuales y total CLP con impuestos, elige comprar como invitado o mediante su cuenta de Mi Posada y proporciona datos de contacto. Por ahora, solo está habilitado el retiro gratuito en tienda; los envíos requieren cotización por consulta.
3. El cliente revisa el pedido y acepta los términos explícitamente. El servidor recalcula cada precio, nombre, cantidad y total y guarda una solicitud inmutable en `pdh_orders`, con fecha, versión y copia de las condiciones. **No crea un cobro ni reserva stock en este paso.**
4. En **Admin → Pedidos**, la tienda comprueba las unidades físicas, los detalles y el importe. Puede rechazar sin cobro (Resend envía el motivo) o aprobar. Si el catálogo cambió de precio, nombre o stock, no se permite aprobar el pedido anterior: debe ser rechazado y solicitado nuevamente por el cliente.
5. Al aprobar se bloquean las filas de inventario en una transacción y se descuentan las cantidades de stock disponible. Solo entonces se crea una order de Checkout Pro mediante Mercado Pago Orders API, con el monto exacto, ítems e identificador idempotente.
6. Resend envía el enlace **únicamente por correo**, acompañado de todos los productos, cantidades, precios, retiro, importe y referencia. El enlace dura 24 horas desde su creación. No se presenta un acceso de pago directo en el carro ni en el historial.
7. La notificación firmada de Mercado Pago y la consulta autenticada del recurso permiten verificar que el monto completo en CLP fue acreditado. Resend envía la confirmación escrita íntegra al cliente. Un pago pendiente, una URL de retorno o un cambio manual no pueden marcar un pedido como pagado.
8. La tienda registra la entrega en el panel tras verificar nuevamente el pago. Una cancelación confirmada sin pago devuelve el stock exactamente una vez. Un reembolso o contracargo requiere revisión de inventario/entrega; no se repone automáticamente mercancía que pudiera haber sido entregada.

## Configuración por ambiente

Mantener `PDH_SHOP_ENABLED=false` hasta completar configuración y prueba. Nunca almacenar credenciales con prefijo `NEXT_PUBLIC_` ni en Git.

| Variable | Uso |
| --- | --- |
| `PDH_SHOP_ENABLED` | Habilita solicitudes y aprobaciones: `true` solo cuando todo esté listo. |
| `MERCADO_PAGO_ACCESS_TOKEN` | Access Token exclusivo de la aplicación Checkout Pro del comercio, de prueba en Preview y real en Production. |
| `MERCADO_PAGO_WEBHOOK_SECRET` | Clave de firma del webhook del ambiente correspondiente. |
| `RESEND_API_KEY` | API key privada de Resend, idealmente limitada a envíos desde el dominio verificado. |
| `PDH_ORDER_FROM_EMAIL` | Identidad de un dominio verificado, p.ej. `Posada del Hechicero <pedidos@posadadelhechicero.cl>`. |
| `NEXT_PUBLIC_APP_URL` | URL HTTPS real y accesible del ambiente. |
| `CRON_SECRET` | Secreto del cron de Vercel, ya utilizado por otros procesos. |

### Mercado Pago

- En la cuenta de **Franher SpA / Posada del Hechicero**, crear o seleccionar una aplicación de pagos online, desarrollo propio, **Checkout Pro vía Orders API**, Chile. No reutilizar una aplicación de otro negocio.
- Configurar una URL HTTPS pública de webhook en cada ambiente: `<NEXT_PUBLIC_APP_URL>/api/compras/webhook`. Activar **Order (Mercado Pago)** / `orders_v2`. Guardar la clave de firma en la variable privada correspondiente.
- Usar credenciales de prueba y comprador de prueba en Preview. Revisar la URL de retorno y el historial de notificaciones. En Vercel Preview, comprobar que la protección del deployment permite recibir webhooks sin iniciar sesión; no exponer otros recursos privados.
- Referencias: [Crear order de Checkout Pro](https://www.mercadopago.cl/developers/es/docs/checkout-pro-orders/create-order), [notificaciones](https://www.mercadopago.cl/developers/es/docs/checkout-pro-orders/notifications), [vigencia](https://www.mercadopago.cl/developers/es/docs/checkout-pro-orders/additional-settings/define-order-validity).

### Resend

- Agregar el dominio de envío al panel de Resend y configurar sus registros DNS (SPF/DKIM, y DMARC según configuración). Esperar que figure verificado.
- Crear una API key privada de envío e ingresar el remitente verificado. En Preview usar una key de pruebas/dedicada y destinatarios de prueba. Evitar seguimiento de clics en enlaces de pago si está habilitado en la cuenta.
- Hay tres correos transaccionales: aprobación con enlace de pago, rechazo sin cargo y confirmación de compra aprobada con copia de términos. No se usan para marketing.
- Los reintentos se controlan con identificadores idempotentes y fechas de envío en Neon. Un fallo se puede reintentar desde Admin → Pedidos. Si el enlace ya expiró, comprobar en Mercado Pago y solicitar un nuevo pedido; no crear otro cobro por el mismo pedido.

## Estados y operación

| Estado | Significado |
| --- | --- |
| Pendiente de aprobación | Cliente confirmó; sin stock reservado ni cobro. |
| Pedido no aprobado | Rechazado por la tienda, sin cobro. |
| Preparando pago | Stock reservado; creación idempotente de la order o envío en curso. |
| Esperando pago | Enlace generado y correo enviado o pendiente de reintento. |
| Pago en verificación | Mercado Pago aún procesa/revisa. No entregar. |
| Pago aprobado | Importe CLP íntegro verificado. |
| Cancelado | Cancelación/expiración verificada; stock liberado. |
| Reembolsado / revisión | Gestionar manualmente incidencias, producto entregado, discrepancias o devolución desde Mercado Pago. |

El campo stock del catálogo expresa **unidades libres para venta**, no el total físico incluyendo compras reservadas. Al aprobar, apartar físicamente el pedido y evitar vender esas unidades por otros canales. No sobrescribir inventario con un conteo que incluya reservas. No borrar productos con reservas pendientes. Cuando un pago se cancela en el proveedor, el webhook o la conciliación devuelve existencias; si la fila ya no existe o no tiene stock definido, el pedido queda en revisión.

En Vercel hay una conciliación diaria (compatible con cron de frecuencia diaria); los webhooks son la vía inmediata. El administrador también puede actualizar manualmente. No se aplican reembolsos automáticos. Si el pago no está verificado, no entregar.

Los pedidos registrados se vinculan al UUID estable de Mi Posada. Los de invitados se consultan desde el navegador original, mediante una cookie aleatoria HttpOnly; el enlace de Mercado Pago y la confirmación de compra se reciben por correo y pueden abrirse en otro dispositivo. 

## Migraciones y pruebas

- Migración: `migrations/neon/20261209_compras.sql`. Aplicar con conexión directa a la rama correspondiente antes del despliegue; primero Preview, finalmente Production tras validar el flujo. La tabla es privada con RLS, sin permisos para `pdh_reader`.
- Pruebas unitarias: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- Prueba de integración aislada (usa servicios HTTP simulados, no genera pagos ni envía correos): `pnpm exec node --conditions=react-server --import tsx --env-file=<archivo-privado-aislado> tests/shop-neon.ts`. El archivo debe especificar `DATABASE_URL`, `PDH_SHOP_TEST_HOST` (hostname exclusivo de la rama aislada), y configuración de Neon Auth de prueba. Nunca usar Production.
- Flujo de prueba real en Preview: invitado y cuenta; cliente confirma; tienda aprueba/rechaza; verificar que solo aprobación descuenta stock; validar correo con detalle y enlace; efectuar pago únicamente de prueba; comprobar webhook y comprobante; simular cancelación/expiración; revisar que no existan duplicados.

## Documentos legales

Se actualizan Términos y condiciones, Política de privacidad y FAQ, indicando la doble confirmación, ausencia de cobro antes de aprobar, precio y stock, retiro y envíos por consulta, Mercado Pago, Resend, aceptación verificable y confirmación escrita. Los documentos pueden descargarse antes de contratar. La política debe revisarse con el responsable del comercio antes de abrir pagos reales, incluidas la retención de datos, obligaciones tributarias/boleta, tiempos reales de retiro y requisitos de la Ley 19.496, Reglamento de Comercio Electrónico y Ley 19.628 con sus modificaciones.
