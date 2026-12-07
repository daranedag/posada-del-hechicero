# La Posada del Hechicero

Prototipo comercial y funcional para la tienda de juegos de mesa y TCG de Valdivia. Incluye sitio público, calendario conectado a Neon y un portal completo de torneos de Magic: The Gathering.

## Funcionalidades

- Vitrinas para juegos de mesa y Magic: The Gathering.
- Eventos, ubicación y contacto directo por Instagram.
- Portada administrable con redes sociales, dirección, horarios, búsqueda de juegos y formulario que copia la consulta y abre el chat de Instagram.
- Gestión de textos, enlaces y fotografías desde `/admin/sitio`.
- Historial privado de consultas anteriores en `/admin/consultas`.
- Panel privado para crear torneos con código y enlace compartible.
- Inscripción sin cuenta para jugadores y enlace privado de edición.
- Historial de versiones de cada decklist.
- Parser compatible con Moxfield, ManaBox, Arena, MTGO, MTGTop8 y texto simple.
- Validación carta por carta mediante Scryfall para Standard, Pioneer, Modern y Pauper.
- Control de mazo principal, sideboard, límite de copias y legalidad/baneos.
- Ingreso de standings y exportación ZIP preparada para el formulario de MTGTop8.

## Mi Posada

El área personal permite ingresar con Google, editar un perfil privado, guardar
favoritos y sincronizar la lista de consultas entre dispositivos. Incluye agenda
personal, biblioteca de mazos, historial de torneos, estadísticas y XP configurable.
Los visitantes
pueden seguir navegando y consultando productos sin cuenta. Consulta
[la documentación de Mi Posada](docs/mi-posada.md) para las rutas, migración y pruebas.

## Stack

- Next.js 16, React 19, TypeScript y Tailwind CSS.
- Neon para PostgreSQL y autenticación con Google; ImageKit para las imágenes.
- Scryfall como fuente de datos y legalidad de cartas.
- Despliegue previsto en Vercel.

## Configuración local

1. Copia `.env.example` a `.env.local` y completa las credenciales.
2. Instala dependencias con `pnpm install`.
3. Inicia el proyecto con `pnpm dev`.
4. Abre `http://localhost:3000`.

Variables requeridas:

```text
DATABASE_URL=
DATABASE_URL_UNPOOLED=
NEON_AUTH_BASE_URL=
NEON_AUTH_COOKIE_SECRET=
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_INSTAGRAM_URL=https://www.instagram.com/posada.delhechicero/
PDH_ADMIN_EMAILS=admin@example.com,otro-admin@example.com
```

El panel usa Google mediante Neon Auth. `PDH_ADMIN_EMAILS` es una lista privada, separada por comas, punto y coma o espacios, y es la autoridad para conceder acceso: una cuenta autenticada solo entra si su correo verificado aparece allí. Al autorizarse por primera vez se registra automáticamente en `pdh_admins`; si deja de estar permitida, su registro se revoca al siguiente acceso. Las claves privadas solo se usan en el servidor y `.env.local` no se versiona.

## Neon

El proyecto está vinculado a **posada-del-hechicero** en Neon. Todo el dominio de esta aplicación usa el prefijo `pdh_`. La migración consolidada está en `migrations/neon/20261109_pdh.sql`; las migraciones anteriores de la raíz se conservan como historial de InsForge y no deben aplicarse a Neon. Consulta [el informe de migración](docs/neon-migration.md) para el inventario, importación, verificación y configuración de acceso.

Migraciones históricas en `migrations/`:

- `20260830213000_pdh-initial-schema.sql`: catálogo, eventos, torneos, jugadores, decklists, cartas, standings y políticas RLS.
- `20260830224000_pdh-site-settings.sql`: contenido editable e imagen principal.
- `20260830233000_pdh-public-demo-content.sql`: evento público confirmado usado en la demostración.
- `20260904010000_pdh-site-content.sql`: secciones de la portada, textos repetibles, fotografías, consultas y políticas RLS.
- `20260909010000_allow-deadline-after-start.sql`: permite definir el cierre de listas antes o después del inicio del torneo.

El modelo editorial usa exclusivamente tablas con prefijo `pdh_`:

- `pdh_site_sections`: encabezado, título, descripción, orden y visibilidad de cada sección.
- `pdh_site_items`: textos y enlaces repetibles, como redes, dirección y filas de horario.
- `pdh_site_media`: fotografías por sección; conserva URL y clave de almacenamiento para poder eliminarlas correctamente.
- `pdh_contact_submissions`: historial de consultas privadas anteriores; el formulario actual no guarda mensajes en la base de datos.

Las fotografías existentes se conservan en ImageKit o archivos locales; la referencia histórica de InsForge a la imagen principal se resuelve a `/images/posada-hero.png`. Las nuevas imágenes se suben a ImageKit y se vinculan en `pdh_site_media`: `image_url` contiene la URL pública y `image_key` guarda `imagekit:<fileId>`. Quitar o reemplazar una imagen de ImageKit en el sitio conserva el archivo en la biblioteca, porque puede estar usado en otras secciones. Los archivos subidos que todavía no se guardaron también quedan disponibles allí.

## ImageKit en local

Completa estas variables en `.env.local` (ya están documentadas en `.env.example`):

```dotenv
IMAGEKIT_PUBLIC_KEY=public_...
IMAGEKIT_PRIVATE_KEY=private_...
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/tu_imagekit_id
IMAGEKIT_UPLOAD_FOLDER=/posada-del-hechicero
```

Obtén las claves en [ImageKit > Developer options > API keys](https://imagekit.io/docs/api-keys) y copia el URL endpoint de tu cuenta. La clave debe permitir listar, consultar y subir archivos. `IMAGEKIT_UPLOAD_FOLDER` es opcional y usa `/posada-del-hechicero` si no se define. La clave privada nunca se envía al navegador; el servidor autoriza cada subida con una firma temporal de diez minutos. No agregues el prefijo `NEXT_PUBLIC_` a la clave privada.

Reinicia `pnpm dev` después de cambiar las variables. El loader de imágenes global toma el endpoint público de `IMAGEKIT_URL_ENDPOINT`; también admite un dominio personalizado HTTPS configurado en ImageKit. Usa `components/site-image.tsx` para todas las imágenes del sitio y los formularios: genera variantes responsive directamente en ImageKit (`tr=w-…,q-…,c-at_max,f-auto`) en lugar de `/_next/image`. Los recursos locales, externos, GIF y URLs ya transformadas o firmadas se entregan directamente, sin transformación de Vercel. No es necesario modificar las URLs ni los identificadores almacenados en la base de datos.

Para probar:

1. Inicia sesión con un correo de `PDH_ADMIN_EMAILS` y abre `/admin/sitio`.
2. En Fotografías de una sección, usa **Subir imagen** (JPG, PNG, WebP, AVIF o GIF de hasta 5 MB) o **Explorar ImageKit**. La biblioteca muestra imágenes públicas de toda la cuenta, con búsqueda por nombre y paginación.
3. Selecciona una imagen y revisa su vista previa y URL. Completa el texto alternativo, pie y orden; pulsa **Guardar foto** para vincularla en la base de datos y verla en la portada.
4. En una foto existente, selecciona otra imagen y guarda para reemplazarla. **Cancelar selección** conserva la imagen previa.
5. Comprueba la reutilización en dos secciones: quitarla de una no debe romper la otra.

La subida es directa desde el navegador a ImageKit para evitar el límite de cuerpo de las funciones del alojamiento. Antes de guardar, el servidor vuelve a consultar el archivo por su ID y comprueba que sea una imagen pública compatible; no confía en una URL enviada por el formulario. Si falta configuración o falla ImageKit, la biblioteca muestra el error y permite reintentar.

## Verificación

### Publicaciones de Instagram

La sección Redes consulta exclusivamente las tres publicaciones recientes de
`@posada.delhechicero`. Neon conserva la última respuesta válida (hasta tres
publicaciones) y la fecha de sincronización. Las visitas pueden actualizarla
cada 15 minutos; si existe una copia previa, se sirve inmediatamente y se
actualiza en segundo plano. Ante errores, se conserva la copia anterior.
La galería estática de `/admin/sitio` solo se utiliza si todavía no hay una copia.
Las imágenes de Meta son URLs temporales: si caducan durante una interrupción,
la tarjeta sigue mostrando su texto, fecha y enlace al post original.

**Activación por entorno:**

1. Aplicar `migrations/neon/20261207_instagram_integracion.sql` con la conexión
   directa de la rama correspondiente antes de desplegar la aplicación.
2. Configurar `IG_TOKEN_ENCRYPTION_KEY` (32 bytes aleatorios en hexadecimal,
   64 caracteres) y `CRON_SECRET` (secreto aleatorio de al menos 32 caracteres)
   en las variables privadas de Vercel. Usar claves distintas entre entornos,
   y mantener estable la clave de cifrado. No replicar tokens de producción
   hacia preview o desarrollo. No imprimir ni compartir los secretos.
3. Desplegar y entrar como administrador a `/admin/integraciones`. Generar
   un nuevo token de larga duración para la cuenta profesional de la Posada
   en Meta, con permiso `instagram_business_basic`, y pegarlo en el formulario
   privado. El servidor valida la cuenta y obtiene las publicaciones antes
   de guardar la credencial cifrada (AES-256-GCM) en Neon.
   Si existe un `IG_TOKEN` de entorno válido, se puede usar inicialmente;
   un token administrado en Neon tiene prioridad. Una vez conectado el
   token en Neon, el antiguo `IG_TOKEN` ya no es necesario.
4. Comprobar el estado, la sincronización y las tres tarjetas. El botón
   «Actualizar publicaciones» evita la espera de 15 minutos.

El cron de Vercel ejecuta `GET /api/cron/instagram` diariamente a las 10:00 UTC
(solo producción; protegido por `CRON_SECRET`). Intenta renovar por primera vez
transcurridas 24 horas desde el alta del token y después cada 30 días, o antes
si faltan 15 días para vencer; guarda la vigencia efectiva devuelta por Meta.
Si una renovación falla, conserva la credencial anterior y reintenta en la
siguiente revisión diaria elegible. Si el token ya expiró o se revocó, se debe
generar uno nuevo en Meta y reconectar desde el panel. No requiere otro despliegue
para reemplazar la credencial. El cron se valida manualmente en preview con
el secreto de ese entorno. Los logs muestran solo códigos de error seguros.

Prueba específica: `pnpm exec node --conditions=react-server --import tsx --test tests/instagram-posts.test.ts tests/instagram-integration.test.ts`.

```text
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Antes de desplegar en Vercel, configura las variables privadas de Neon, cambia `NEXT_PUBLIC_APP_URL` por el dominio definitivo y registra su origen con `neon neon-auth domain add https://tu-dominio`. Configura credenciales Google propias en Neon Auth para producción.

## Calendario de eventos

- `/eventos`: calendario mensual con hoy destacado, detalle por día, actividades habituales y especiales. Los estados se calculan con la hora de Chile. Las consultas copian un mensaje con el nombre, fecha y hora del evento y abren Instagram; el visitante lo pega y envía.
- `/admin/eventos`: calendario de administración y lista paginada de programaciones, incluidos borradores, historial y cancelaciones. Los eventos son independientes de los torneos y no gestionan inscripciones ni cupos.
- **Nuevo evento** permite definir fecha, inicio, término (mismo día o siguiente), categoría, descripción, ubicación e imagen opcional mediante la biblioteca de ImageKit. Al duplicar se crea un borrador para revisar antes de publicar.
- **Repetir semanalmente** admite varios días y una fecha de término opcional. El horario se conserva en `America/Santiago`, incluso al cambiar el horario de verano. Si una hora recurrente no existe durante el cambio de hora, se adelanta una hora; los formularios avisan si se intenta programar directamente una hora inexistente.
- Al editar una fecha semanal, **Solo esta fecha** crea una excepción; **Esta fecha y las siguientes** divide la programación sin cambiar su historial. Las excepciones posteriores se conservan si todavía pertenecen a la nueva programación. Cancelar una sesión la marca como cancelada; cancelar un evento especial o una programación la retira de la vista pública.

La migración `20260915010000_pdh-event-calendar.sql` agrega campos de repetición a `pdh_events`, la tabla `pdh_event_exceptions` y la función transaccional `pdh_save_calendar_event`. Las escrituras se realizan exclusivamente desde acciones de servidor que verifican al administrador. Los visitantes solo pueden leer información publicada. No se modifican las tablas de torneos.

El calendario y sus funciones están incluidos en el esquema consolidado de Neon. Las pruebas de integración se ejecutan en una rama `migration-*`, con fixtures que se revierten o eliminan al terminar.

Validación:

```sh
pnpm test
pnpm lint
pnpm typecheck
pnpm build
# Integración con el backend configurado, sin cambios persistentes:
pnpm exec node --conditions=react-server --import tsx --env-file=.env.neon-migration.local tests/neon-integration.ts
# Con pnpm dev --hostname 127.0.0.1 --port 3100 activo y Chrome en macOS:
pnpm exec node tests/event-calendar-browser.mjs
```

La prueba de navegador crea una ruta local temporal con fixtures, comprueba el calendario y el editor sin enviar formularios y la elimina al terminar. Las capturas se guardan en `/tmp/pdh-calendar-*.png`. No crea eventos ni envía mensajes a Instagram.
