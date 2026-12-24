# Posada del Hechicero

## Registro de mejoras UX/UI implementadas

**Fecha de corte:** 19 de diciembre de 2026 · **Rama:** `mejoraUI`, integrada en `preview` · **Estado:** diseño aprobado por la tienda el 24 de diciembre de 2026, pendiente de revisión técnica y publicación.

Este documento reúne los cambios implementados durante la reorganización del sitio público y del panel de administración, y las sucesivas etapas de mejora de la experiencia de compra. Se priorizó la claridad, la navegación según la intención de uso, la reducción de información simultánea y la continuidad visual, manteniendo el manual de marca de la Posada.

Las imágenes son capturas reales del entorno de desarrollo local (`localhost:3000`), no propuestas de diseño ni imágenes generadas. Las capturas administrativas se limitaron a regiones sin datos identificativos de clientes ni detalles de transacciones. Los datos de catálogo, contadores y publicaciones reflejan el ambiente de desarrollo en la fecha de captura y pueden variar.

## 1. Sitio público

### 1.1. Navegación y nueva organización del contenido

**Antes:** gran parte de la navegación y de la información de la tienda, su comunidad y las compras competían por el espacio disponible en el encabezado y la portada.

**Implementado:** el encabezado se organiza en tres grupos de navegación, además de los accesos directos mediante iconos.

| Grupo | Contenido |
| --- | --- |
| **Tienda** | Catálogos de juegos de mesa, Magic, Pokémon, singles, accesorios y preventas. |
| **Comunidad** | Calendario de actividades, torneos e inscripción de mazos. |
| **Nosotros** | Información de la tienda, dirección, horarios, redes sociales, contacto y preguntas frecuentes. |

- El logo permite regresar al inicio; la barra de anuncios conserva enlaces a actividades y preventas.
- Se uniformaron los controles de búsqueda, consultas, carro de compras, Mi Posada y cambio de tema. Los tooltips explican la función de los botones y se conservan nombres accesibles para lectores de pantalla.
- En móvil, la navegación se presenta mediante un menú lateral, evitando que los enlaces ocupen todo el encabezado.
- Se distinguen las acciones de compra de las consultas; los singles de Magic mantienen su enlace externo al marketplace de Scry.

![Portada pública con navegación agrupada en Tienda, Comunidad y Nosotros y controles de acceso directo](ux-ui-capturas/publica-home.png)

*Figura 1. Portada pública y encabezado. Captura local del diseño actual en tema oscuro.*

**Beneficio esperado:** menos opciones simultáneas, rutas de navegación reconocibles y un acceso más directo a los productos, actividades o datos de la tienda.

### 1.2. Home más enfocado en productos

**Antes:** la portada acumulaba bloques de ventas, calendario, información institucional, servicios, redes y opiniones.

**Implementado:** la portada conserva el bloque principal de bienvenida, la tienda y sus vitrinas de productos, más Instagram como único bloque adicional de contenido. El calendario tiene su propia ruta (`/calendario`), mientras que la información institucional, ubicación, horarios, redes y contacto se agrupan en `/nosotros`.

- Se mantienen llamadas a la acción hacia la tienda y el calendario.
- Se concentra la atención en explorar los catálogos y encontrar productos disponibles.
- Las secciones trasladadas siguen accesibles desde la navegación y el pie de página; no se eliminó su funcionalidad.

![Página Nosotros con la presentación de la Posada y accesos a próximos torneos y tienda](ux-ui-capturas/publica-nosotros.png)

*Figura 2. Página Nosotros, separada de la experiencia principal de compra.*

### 1.3. Instagram

**Antes:** el widget tenía alturas desiguales y, en determinadas resoluciones, podía generar problemas de alineación y desplazamiento horizontal.

**Implementado:** se presentan las tres últimas publicaciones en tarjetas uniformes, con miniatura, extracto del texto, fecha y enlace a Instagram. En pantallas amplias se utiliza una cuadrícula de tres columnas; en móvil se utiliza una composición compacta de imagen y texto.

![Tres tarjetas de Instagram alineadas, con encabezado y enlace al perfil](ux-ui-capturas/publica-instagram.png)

*Figura 3. Instagram como único bloque adicional después del contenido comercial del Home.*

**Beneficio esperado:** las noticias y novedades de redes complementan la portada sin competir con el flujo de compra.

### 1.4. Footer organizado por propósito

**Antes:** los enlaces, dirección, redes y datos comerciales no tenían una jerarquía suficientemente clara.

**Implementado:** se redistribuyó el footer en cuatro columnas en escritorio y una composición adaptable a móvil:

1. Identidad de la Posada, descripción editable y redes sociales.
2. Tienda: accesos a catálogos, singles, preventas y accesorios.
3. Comunidad: calendario, torneos, Mi Posada, preguntas frecuentes y pedidos.
4. Visítanos: ubicación, horarios, información de envíos y contacto.

La información legal y los enlaces de términos y privacidad aparecen en una franja inferior independiente.

![Footer con identidad, Tienda, Comunidad, Visítanos y enlaces legales](ux-ui-capturas/publica-footer.png)

*Figura 4. Distribución del pie de página en escritorio.*

### 1.5. Opiniones de Google

La sección de opiniones se trasladó a Nosotros y se compactó mediante un bloque de valoración general y un carrusel de opiniones destacadas. Se incorporaron controles anterior/siguiente, indicador de posición, desplazamiento y enlace a todas las opiniones. La implementación considera la preferencia de movimiento reducido.

**Beneficio esperado:** conservar la confianza que aportan las opiniones sin ocupar una sección extensa de la portada. Se comprobó visualmente el carrusel en el navegador, pero no se incluye una captura de reseñadores identificables.

## 2. Descubrimiento de productos y compra

### 2.1. Catálogos públicos, búsqueda y fichas de productos

- Las tarjetas de los productos y singles se unificaron con los componentes utilizados en las vitrinas.
- Los productos que admiten compra online se distinguen de los que deben consultarse a la tienda.
- Se mejoraron los filtros de nombre, precio, disponibilidad, orden y recién agregados. Parte de los filtros se puede plegar en pantallas pequeñas y el catálogo conserva la selección en la URL cuando corresponde.
- Se mantienen la carga progresiva del catálogo y enlaces de detalle. Las fichas de productos y singles Pokémon permiten revisar información y disponibilidad antes de agregar al carro.
- La búsqueda general y las vitrinas facilitan localizar artículos sin depender únicamente de la categoría.

**Beneficio esperado:** reducir el tiempo necesario para encontrar un producto y reconocer si se puede comprar o si requiere consulta.

### 2.2. Carro lateral y revisión del carro

Se diseñó un carro lateral compacto, accesible desde cualquier página pública, con imagen, nombre, precio, cantidad, stock y acciones para agregar, disminuir o quitar unidades. Si se elimina un producto, se permite deshacer la operación. La acción principal lleva a `/carro` para revisar la compra.

**Últimos ajustes implementados:**

- En la primera consulta se presenta un skeleton que ocupa el espacio de los productos, en lugar de mostrar nombres ficticios como «Producto del carro».
- Durante la carga se muestran mensajes temáticos alternados, por ejemplo, «Consultando el grimorio de compras» y «Reuniendo los tesoros de tu carro».
- Al modificar la cantidad, se conserva la información disponible del producto, incluida su imagen y nombre, mientras se verifica el stock y precio en segundo plano.
- El total estimado responde inmediatamente a las cantidades. La cotización vigente se mantiene separada de la representación visual para evitar que se confirme un pedido con datos obsoletos.
- Si la verificación falla, se informa el problema; los datos de la última consulta no se presentan como una confirmación nueva.

```mermaid
flowchart LR
    A[Carro abierto] --> B{¿Datos disponibles?}
    B -- No --> C[Skeleton y mensaje temático]
    B -- Sí --> D[Mostrar productos]
    C --> D
    D --> E[Modificar cantidad]
    E --> F[Conservar productos y recalcular estimación]
    F --> G[Verificar stock y precio]
    G -- Cotización vigente --> H[Habilitar avance]
    G -- Error o incidencia --> I[Informar y solicitar corrección]
```

*Figura 5. Diagrama del comportamiento implementado; no corresponde a una captura de pantalla. La animación inicial y el cambio de cantidad quedan pendientes de captura y validación visual interactiva.*

### 2.3. Checkout guiado en tres pasos

La página de revisión del carro presenta un recorrido progresivo, evitando un formulario de compra único y demasiado extenso.

| Paso | Qué ve y hace el cliente |
| --- | --- |
| **1. Carro** | Verifica productos, precios y cantidades; corrige incidencias antes de continuar. |
| **2. Datos y entrega** | Elige cuenta Mi Posada o compra como invitado, completa contacto y revisa condiciones de retiro. |
| **3. Confirmación** | Revisa el resumen de productos y datos, acepta condiciones expresamente y solicita aprobación. |

- Se incorporaron validaciones por campo, navegación de regreso y aviso explícito de que solicitar aprobación no genera un cobro.
- El resumen de pedido muestra productos, total en CLP y retiro en tienda. Se conservan datos visibles al actualizar la cotización.
- La confirmación final requiere una cotización válida, una revisión coherente de los datos y aceptación de las condiciones; si el precio cambia, se debe revisar nuevamente.
- La aprobación y el inicio del pago siguen sujetos a las reglas establecidas de inventario, no a una simple acción visual del usuario.

### 2.4. Seguimiento de compras y recuperación de pedidos

- `/compras` agrupa los pedidos en **Requieren tu atención**, **En seguimiento** e **Historial**.
- El detalle del pedido muestra su estado, un mensaje que explica el siguiente paso, la línea de tiempo, productos y datos de retiro cuando corresponde.
- El enlace de pago puede aparecer únicamente cuando el servidor confirma que cumple las condiciones de habilitación, además de ser enviado por correo.
- Se implementó la recuperación segura de pedidos de invitado mediante un enlace personal recibido por correo, permitiendo consultar el pedido desde otro dispositivo cuando el enlace es válido.
- Se ofrecen enlaces de ayuda y contacto con la tienda ante incidencias.

**Beneficio esperado:** el cliente sabe qué sucedió y qué debe hacer a continuación, sin interpretar estados internos de Mercado Pago ni repetir solicitudes de compra.

## 3. Panel de administración

### 3.1. Navegación administrativa independiente

**Antes:** los módulos administrativos no disponían de una navegación persistente y organizada de forma uniforme según sus tareas.

**Implementado:** el panel utiliza una estructura propia, separada de la navegación pública, con menú lateral persistente en escritorio y desplegable en móvil. Los módulos se agrupan funcionalmente de la siguiente forma:

| Grupo | Módulos |
| --- | --- |
| Ventas | Pedidos online y consultas |
| Inventario | Catálogos y singles |
| Juego organizado | Eventos, torneos, experiencia y logros |
| Sitio y configuración | Contenido y apariencia, integraciones |

Se incorporaron enlaces para regresar a la tienda, cerrar sesión, cambiar de tema y acceder a la creación de torneos. La sección activa queda resaltada.

### 3.2. Catálogo administrativo paginado y con buscador

**Antes:** la edición del catálogo podía implicar desplazarse por una lista extensa con una barra de scroll muy larga.

**Implementado:** el inventario se organiza en una lista compacta paginada de 12 productos por página, con búsqueda por nombre, contador de resultados, categoría activa y acceso al editor individual. La importación desde Excel o CSV se conserva como un bloque desplegable. La lista muestra nombres, disponibilidad y unidades libres y reservadas.

![Catálogo administrativo con menú lateral, pestañas, importación desplegable y búsqueda por nombre](ux-ui-capturas/admin-catalogos.png)

*Figura 6. Inventario dentro del panel administrativo. El catálogo de ejemplo contiene 326 juegos: se puede buscar y consultar en páginas, sin cargar toda la lista visualmente.*

**Beneficio esperado:** búsquedas más rápidas y menos desplazamiento, especialmente con cientos de productos publicados.

### 3.3. Pedidos online agrupados por necesidad de gestión

**Antes:** la navegación presentaba numerosos estados individuales como opciones principales y no era evidente cuáles exigían una acción administrativa.

**Implementado:** cuatro grupos con contadores reemplazan las múltiples pestañas de estado como filtro principal. Los estados específicos siguen disponibles en un selector desplegable.

| Grupo | Función |
| --- | --- |
| **Requieren gestión** | Aprobaciones, incidencias, entregas, reposiciones de stock y comunicaciones pendientes. |
| **En seguimiento** | Espera de pago o verificación de Mercado Pago. |
| **Cerrados** | Entregados, rechazados, cancelados o reembolsados sin incidencias pendientes. |
| **Todos** | Consulta del historial completo. |

Cada pedido conserva su estado exacto y puede indicar la razón por la que necesita atención. La clasificación prioriza las incidencias por resolver y no modifica los estados ni el inventario. Los resultados se paginan de 15 en 15.

![Panel de pedidos con cuatro grupos, cantidad de pedidos y filtro avanzado desplegable](ux-ui-capturas/admin-grupos-pedidos.png)

*Figura 7. Vista priorizada de pedidos. La advertencia de compras deshabilitadas corresponde a la configuración local en el momento de la captura.*

### 3.4. Detalle de pedidos y acciones contextualizadas

**Antes:** datos del pedido, fechas, registros de envío y botones de operación aparecían mezclados, dificultando reconocer qué hacer.

**Implementado:** al expandir un pedido, la información se presenta en secciones separadas:

- **Detalle:** cliente, productos, cantidades, importe y entrega.
- **Situación actual:** resumen de inventario y pago, con alertas y correos pendientes cuando corresponde.
- **Acciones del pedido:** operaciones disponibles según el estado real; aprobación, rechazo, verificación, entrega, cancelación, recuperación y reembolsos.
- Las operaciones sensibles conservan sus formularios de confirmación, motivos y comprobaciones.

![Situación de inventario y pago, con acciones de verificación y registro de entrega](ux-ui-capturas/admin-acciones-pedido.png)

*Figura 8. Acciones de gestión diferenciadas de la información de estado. Captura parcial para excluir datos de clientes.*

Se agregaron tooltips a las 12 variantes de botones de gestión, explicando el propósito y el efecto de cada acción. Por ejemplo, registrar la entrega comprueba el pago antes de registrar el retiro; verificar pago actualiza el estado y puede reintentar correos; solicitar reembolso no libera automáticamente el stock.

### 3.5. Historial cronológico y auditoría

El historial se separó de las acciones para distinguir lo ocurrido de lo que todavía se puede hacer. La línea de tiempo incluye los hitos registrados y sus fechas; una segunda columna presenta las comunicaciones enviadas. La información técnica —identificadores y evidencia de auditoría, cuando existan— queda en un apartado desplegable.

![Historial del pedido, comunicaciones enviadas e información técnica plegada](ux-ui-capturas/admin-historial-pedido.png)

*Figura 9. Nueva presentación cronológica de la actividad y comunicaciones.*

**Beneficio esperado:** identificar rápidamente la situación de cada pedido, reducir errores operativos y facilitar la revisión de incidencias sin tener que interpretar una lista de textos sueltos.

## 4. Criterios transversales de experiencia de usuario

La implementación conserva los colores, tipografías y componentes del manual de marca, incluidos los temas claro y oscuro. Los criterios utilizados fueron:

- Arquitectura de información basada en tareas y necesidades del visitante o administrador.
- Jerarquía visual mediante títulos, espaciamiento, tarjetas y acciones principales/secundarias.
- Adaptación a diferentes anchos de pantalla, evitando scroll horizontal innecesario.
- Nombres accesibles en controles de iconos, estados de foco visibles, navegación por teclado y avisos de estado para tecnología asistiva cuando corresponde.
- Retroalimentación durante las cargas y operaciones, con skeletons y avisos temáticos; se distingue una estimación de una confirmación del servidor.
- Protección frente a acciones accidentales o estados ambiguos: confirmaciones, mensajes de error, posibilidad de deshacer y validaciones antes de continuar.

## 5. Verificación y alcance

| Comprobación | Resultado |
| --- | --- |
| `pnpm typecheck` | Aprobado en la última implementación. |
| `pnpm lint` | Aprobado en la última implementación. |
| `pnpm test` | 180/180 pruebas aprobadas en la última implementación. |
| Capturas visuales | Ocho imágenes reales del entorno local; ilustran los principales cambios públicos y administrativos. |
| Validación integral | Parcial al 24 de diciembre de 2026: compra como invitado en vista móvil local, páginas públicas a 360 y 1366 px, portada en tema claro y panel en Preview. Pendiente repetir los pagos de prueba en Preview con la interfaz nueva y probar en teléfonos reales. |

Los cambios UX/UI no sustituyen las validaciones del servidor ni implican que las integraciones de pago estén habilitadas en el entorno local. La publicación de la rama y cualquier prueba real de Mercado Pago quedan fuera de este registro. No se realizaron pedidos, cobros, entregas ni reembolsos para obtener las imágenes.

### Siguientes pasos propuestos (no implementados en esta etapa)

1. Etapa 5: auditoría visual y funcional integral, pruebas automáticas de navegador y regresión en Preview.
2. Etapa 6: dashboard comercial para gestión diaria.
3. Etapa 7: historial de movimientos de inventario, ventas presenciales y reposición.
4. Etapas posteriores: mejoras comerciales, fidelización y ampliación del comercio electrónico.

## 6. Referencias internas

- [Flujo funcional de compras online](compras-online.md)
- [Mi Posada](mi-posada.md)
- [Manual de marca](Manual%20de%20marca%20Posada%20del%20Hechicero.pdf)

Las capturas se almacenan junto al documento en `ux-ui-capturas/` para que los enlaces relativos funcionen al abrir el Markdown en el repositorio. No se incluyen capturas anteriores a la reorganización ni imágenes de los datos personales del comprador.
