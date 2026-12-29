# Compras online — Posada del Hechicero

## Flujo funcional

- El botón del carro abre una vista lateral con cantidades editables, disponibilidad y total consultados al servidor. «Revisar pedido» lleva a `/carro`; la vista lateral no crea un pedido, no reserva stock y no inicia un pago.
- En Admin → Pedidos, «Por atender» incluye solicitudes pendientes, pagos por verificar, entregas pendientes e incidencias que requieren gestión; «Entregados» permite consultar el historial de entregas. Los filtros no cambian el estado ni el inventario.

1. Un visitante agrega productos de los catálogos internos o singles Pokémon al carro. Solo se pueden comprar productos publicados con precio positivo y stock conocido. Preventas, productos por encargo, stock desconocido y Marketplace Scry siguen por consulta.
2. En `/carro` el cliente modifica cantidades, revisa precios actuales y total CLP con impuestos, elige comprar como invitado o mediante su cuenta de Mi Posada y proporciona datos de contacto. Elige retiro gratuito en tienda o **envío por pagar** (Starken o Chilexpress, a sucursal o domicilio) e ingresa región, comuna, dirección y RUT de quien recibe. El comprador le paga el envío al courier: no se suma al total ni a la order de Mercado Pago. Requiere `migrations/neon/20270106_envios_por_pagar.sql` (`delivery_method` y `shipping`); sin ella el retiro sigue funcionando, pero los pedidos con envío fallan.
3. El cliente revisa el pedido y acepta los términos explícitamente. El servidor recalcula cada precio, nombre, cantidad y total y guarda una solicitud inmutable en `pdh_orders`, con fecha, versión y copia de las condiciones. **No crea un cobro ni reserva stock en este paso.**
4. En **Admin → Pedidos**, la tienda comprueba las unidades físicas, los detalles y el importe. Puede rechazar sin cobro (Resend envía el motivo) o aprobar. Si el catálogo cambió de precio, nombre o stock, no se permite aprobar el pedido anterior: debe ser rechazado y solicitado nuevamente por el cliente.
5. Al aprobar se bloquean las filas de inventario en una transacción y se descuentan las cantidades de stock disponible. Solo entonces se crea una order de Checkout Pro mediante Mercado Pago Orders API, con el monto exacto, ítems e identificador idempotente.
6. Resend envía el enlace por correo, acompañado de todos los productos, cantidades, precios, retiro, importe y referencia. El enlace dura 24 horas desde su creación. Después de enviado el correo y mientras el enlace esté vigente, el detalle del pedido también muestra «Pagar con Mercado Pago» a quien tiene acceso a ese pedido; el carro nunca ofrece pagar directamente. Si la generación del enlace falla después de aprobar el pedido, se notifica al cliente que su pedido fue aprobado y que recibirá el enlace más tarde. Al solicitar el pedido, recibe además una confirmación de recepción, sin reserva ni cobro.
7. La notificación firmada de Mercado Pago y la consulta autenticada del recurso permiten verificar que el monto completo en CLP fue acreditado. Resend envía la confirmación escrita íntegra al cliente. Un pago pendiente, una URL de retorno o un cambio manual no pueden marcar un pedido como pagado.
8. La tienda registra la entrega en el panel tras verificar nuevamente el pago. Una cancelación confirmada sin pago devuelve el stock exactamente una vez. Un reembolso o contracargo requiere revisión de inventario/entrega; no se repone automáticamente mercancía que pudiera haber sido entregada.

## Configuración por ambiente

En producción el control de compras se administra en **Admin → Integraciones** y se guarda en Neon (inicialmente pausado). En preview/local se mantiene `PDH_SHOP_ENABLED`. Nunca almacenar credenciales con prefijo `NEXT_PUBLIC_` ni en Git.

| Variable | Uso |
| --- | --- |
| `PDH_SHOP_ENABLED` | Solo preview/local: habilita solicitudes y aprobaciones. Producción ignora esta variable. |
| `MERCADO_PAGO_ACCESS_TOKEN` | Access Token exclusivo de la aplicación Checkout Pro del comercio, de prueba en Preview y real en Production. |
| `MERCADO_PAGO_WEBHOOK_SECRET` | Clave de firma del webhook del ambiente correspondiente. |
| `RESEND_API_KEY` | API key privada de Resend, idealmente limitada a envíos desde el dominio verificado. |
| `PDH_ORDER_FROM_EMAIL` | Identidad de un dominio verificado, p.ej. `Posada del Hechicero <pedidos@posadadelhechicero.cl>`. |
| `NEXT_PUBLIC_APP_URL` | URL HTTPS real y accesible del ambiente. |
| `CRON_SECRET` | Secreto del cron de Vercel, ya utilizado por otros procesos. |

**Pausa de compras.** Solo en producción los administradores pueden habilitar o pausar las compras desde Integraciones. Se bloquean nuevas solicitudes y aprobaciones también en el servidor y en la transacción de inventario. Los enlaces ya emitidos, las operaciones de pedidos previamente aprobados, webhooks, conciliación y reembolsos siguen funcionando. El catálogo y el carro permanecen consultables. La activación requiere las credenciales configuradas. El estado inicial tras la migración es pausado y no exige redesplegar para cambiarlo.

**Protección contra abuso.** Cotización: 120 solicitudes por IP cada 5 minutos. Confirmación: 15 por IP cada 15 minutos y 5 por correo destinatario cada hora (incluidos reintentos). Los contadores son atómicos en Neon y compartidos entre instancias. Solo se guardan identificadores HMAC, no IP ni correo en texto claro. Al superar el límite se responde HTTP 429. El cron elimina contadores vencidos.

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

En la base de datos `stock` expresa **unidades libres para venta** y `reserved_stock` las unidades de pedidos aprobados aún no entregados. En el administrador se edita el **stock físico total**, incluyendo las unidades apartadas; el servidor resta las reservas y utiliza la versión de la fila (`xmin`) para rechazar ediciones que quedaron obsoletas. Ejemplo: 10 físicas, 3 reservadas, 7 libres; si se vende una presencialmente, registrar 9 físicas, lo que deja 6 libres. Al aprobar, apartar físicamente el pedido. La base de datos impide eliminar, dejar sin stock conocido o cambiar la identidad de productos/cartas comprometidos. No hay integración con un punto de venta externo: las ventas presenciales deben registrarse oportunamente desde el catálogo.

La reserva, liberación por cancelación y consumo de reserva al registrar retiro viven en una transacción de base de datos con bloqueo de las filas de inventario. Cuando se entrega un pedido, desaparecen las unidades reservadas del conteo físico sin aumentar las libres. La confirmación del pago por sí sola mantiene el pedido apartado. Un reembolso total confirmado por Mercado Pago solo devuelve las unidades de un pedido no entregado mediante el botón administrativo y previa comprobación física. Contracargos y reembolsos parciales requieren revisión, nunca reposición automática.

Si la generación del enlace falla, **la falta del ID remoto no demuestra que no se haya creado una orden**: antes del POST se registra `payment_create_started_at`. Si nunca se inició, se puede cancelar y liberar sin contactar Mercado Pago; las reservas de este tipo también vencen tras 24 horas. Si se inició y no hay respuesta, en Admin → Pedidos → Recuperar orden existente, pulsa «Buscar orden en Mercado Pago». Se consulta la API de Orders por referencia y fecha del intento original, y se verifica el ID, referencia, moneda, monto y estado en una consulta separada antes de asociar el resultado único. Si no se encuentra una orden, aparecen varias o falla la consulta, la reserva sigue protegida. Sigue disponible la recuperación manual por ID. Una orden conocida se cancela desde el panel mediante la API y se verifica de nuevo antes de liberar. Si ya se solicitó la cancelación, tras recuperar el ID pulsa «Reintentar cancelación segura»; no se reenvía el enlace. Si no hay confirmación inequívoca, contactar soporte de Mercado Pago con la referencia del pedido en lugar de liberar a ciegas.

En Vercel hay una conciliación diaria (compatible con cron de frecuencia diaria); los webhooks son la vía inmediata. La conciliación toma hasta 64 pedidos por ejecución en lotes pequeños, respeta un presupuesto de tiempo y prioriza los más antiguos. El administrador también puede actualizar manualmente. No se aplican reembolsos automáticos. Si el pago no está verificado o se solicitó cancelar, no entregar.

La búsqueda usa `limit` y `offset`, y admite los contadores de paginación de Orders tanto numéricos como en formato de texto. Si la respuesta es incompatible, el panel y los logs del servidor muestran el campo no reconocido o la inconsistencia, sin registrar el contenido completo de las órdenes ni las credenciales. El HTTP 200 de la acción del administrador solo indica que Next.js devolvió una respuesta; no implica que Mercado Pago haya confirmado el pedido.

**Cancelación excepcional sin orden de pago.** Tras solicitar la cancelación segura y esperar al menos un minuto, un pedido en revisión sin ID ni enlace de pago emitido puede cancelarse mediante «Cancelar pedido sin orden de pago». El administrador debe verificar independientemente con Mercado Pago que no existe orden ni cobro, registrar la evidencia y el motivo para el cliente y confirmar expresamente. El servidor repite la búsqueda y solo si es válida y vacía registra la auditoría y libera las unidades en una transición atómica de inventario. No es una cancelación remota ni una prueba automática de inexistencia de pago. Si aparece una orden remota tardía, el pedido pasa a revisión sin recuperar stock ni habilitar entrega o enviar enlaces. El correo de cancelación tiene reintentos independientes mediante el panel y cron.

**Pagos rechazados y enlaces vencidos.** Mercado Pago solo permite cancelar órdenes en `created` o `action_required`. Una tarjeta rechazada (`action_required:waiting_retry` o `failed`) mantiene el pedido en «Esperando pago» y se muestra como «Pago rechazado»; el cliente puede reintentar desde el enlace del correo mientras siga vigente. Cuando una orden `failed` sin cobro supera las 24 horas del enlace, más una hora de margen, la conciliación (cron, «Verificar pago» o cancelación) cancela el pedido y libera el stock. Si Mercado Pago responde 404 a una orden conocida, un pedido vencido pasa a revisión sin liberar nada, porque ese error también aparece con credenciales de otra aplicación. Para cerrarlo hay que solicitar la cancelación, esperar un minuto y usar «Cerrar pedido vencido»: exige 48 horas desde la aprobación, un nuevo 404, una búsqueda vacía por referencia y la verificación y evidencia del administrador. Si después aparece un pago, el pedido vuelve a revisión sin recuperar stock ni habilitar la entrega.

La página del pedido consulta a Mercado Pago al abrirse mientras el pago no esté resuelto y repite la consulta unos segundos cuando el cliente vuelve del pago. Los parámetros de la URL de retorno solo activan esa consulta; nunca definen el estado.

Los pedidos registrados se vinculan al UUID estable de Mi Posada. Los de invitados se consultan desde el navegador original, mediante una cookie aleatoria HttpOnly; el enlace de Mercado Pago y la confirmación de compra se reciben por correo y pueden abrirse en otro dispositivo. 

## Migraciones y pruebas

- Migraciones en orden: `migrations/neon/20261209_compras.sql`, `migrations/neon/20261210_compras_reservas.sql`, `migrations/neon/20261216_compras_notificaciones.sql`, `migrations/neon/20261216_compras_cancelacion_sin_orden.sql`, `migrations/neon/20261217_compras_cancelaciones_reembolsos.sql`, `migrations/neon/20261224_compras_enlaces_vencidos.sql`, `migrations/neon/20261226_compras_control_y_limites.sql` y `migrations/neon/20270106_envios_por_pagar.sql`. Aplicar únicamente las pendientes con conexión directa a la rama correspondiente antes del despliegue de esta versión (el mecanismo anterior de descontar stock desde la app no es compatible con los nuevos triggers). Primero validar en una rama aislada, después Preview, finalmente Production. Las tablas de pedidos, configuración y límites son privadas con RLS, sin permisos para `pdh_reader`.
- Los fallos de Mercado Pago muestran el estado HTTP y los códigos de error disponibles en Admin → Pedidos. Los registros del servidor incluyen estos datos y no incluyen credenciales ni cuerpos completos de las solicitudes. El correo de recepción pendiente se puede reintentar desde el panel o mediante la conciliación programada. Los pedidos ya aprobados o rechazados no reciben retroactivamente un mensaje de recepción pendiente.
- Pruebas unitarias: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- `tests/shop-reservations.sql` verifica en Neon intentos de sobreventa, rollback de una reserva parcial, protección de inventario, conteos, cancelación idempotente, entrega y liberación solo tras reembolso total; todos los datos sintéticos se revierten al terminar.
- Prueba de integración aislada (usa servicios HTTP simulados, no genera pagos ni envía correos): `pnpm exec node --conditions=react-server --import tsx --env-file=<archivo-privado-aislado> tests/shop-neon.ts`. El archivo debe especificar `DATABASE_URL`, `PDH_SHOP_TEST_HOST` (hostname exclusivo de la rama aislada), y configuración de Neon Auth de prueba. Nunca usar Production.
- Flujo de prueba real en Preview: invitado y cuenta; cliente confirma; tienda aprueba/rechaza; verificar que solo aprobación descuenta stock; validar correo con detalle y enlace; efectuar pago únicamente de prueba; comprobar webhook y comprobante; simular cancelación/expiración; revisar que no existan duplicados.

## Documentos legales

Se actualizan Términos y condiciones, Política de privacidad y FAQ, indicando la doble confirmación, ausencia de cobro antes de aprobar, precio y stock, retiro y envíos por consulta, Mercado Pago, Resend, aceptación verificable y confirmación escrita. Los documentos pueden descargarse antes de contratar. La política debe revisarse con el responsable del comercio antes de abrir pagos reales, incluidas la retención de datos, obligaciones tributarias/boleta, tiempos reales de retiro y requisitos de la Ley 19.496, Reglamento de Comercio Electrónico y Ley 19.628 con sus modificaciones.
