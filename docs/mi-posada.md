# Mi Posada — etapas de perfil y portal del jugador

## Alcance

- Acceso público con Google mediante Neon Auth. El acceso administrativo sigue
  sujeto al correo verificado y a `PDH_ADMIN_EMAILS`.
- Perfil privado: nombre visible, apodo, selección de avatar temático e intereses.
- Favoritos de los cinco catálogos internos y singles Pokémon. Los singles Magic
  siguen en Scry; todavía no existe sincronización con esa plataforma.
- Lista de consultas persistente para clientes autenticados. Los invitados
  conservan el almacenamiento local y el envío mediante Instagram.
- La lista de invitados se importa al iniciar sesión, sin duplicados ni sustitución
  de la lista previa. Se mantienen hasta 30 consultas y 200 favoritos por cuenta.
  Las consultas que no se pueden importar permanecen en el navegador.
- Los precios y la disponibilidad provienen del catálogo vigente, no del cliente.
  Los artículos despublicados quedan sin detalles y se pueden retirar de la lista;
  si se eliminan del catálogo, sus referencias se eliminan por cascada.

## Segunda etapa: portal del jugador

- **Mis eventos:** guardar una fecha concreta (también de una serie recurrente)
  o marcar intención de asistir. No se reserva cupo; las fechas canceladas,
  eliminadas o finalizadas se identifican en la agenda.
- **Mis mazos:** biblioteca privada de Magic, hasta 50 mazos, borradores y
  validación con el motor Scryfall existente. Una lista ilegal puede guardarse en
  la biblioteca, pero no se puede inscribir en un torneo. Se valida nuevamente
  al inscribir; las modificaciones en la biblioteca no alteran las listas
  históricas de torneos.
  Commander está disponible exclusivamente en esta biblioteca personal.
  Las listas identifican el/los comandantes mediante el encabezado `Commander`
  y el resto de las cartas mediante `Deck`; el total incluye los comandantes.
  Se comprueban 100 cartas, singleton (salvo las excepciones de cada carta),
  identidad de color, elegibilidad de los comandantes y legalidad de Scryfall.
  Las excepciones particulares de identidad de color y las listas con companion
  fuera del mazo requieren revisión manual y pueden guardarse como borrador.
- **Mis torneos:** toda inscripción nueva realizada con una cuenta verificada
  se vincula mediante `pdh_players.user_id`. Solo una inscripción por cuenta y
  torneo. El vínculo recuperable es `/torneos/CODIGO/mi-lista`, protegido por
  sesión y propiedad; permite editar hasta el cierre, luego consultar la última
  versión. Los invitados conservan su enlace privado original. Un invitado puede
  vincular una inscripción con listas abiertas proporcionando el token original;
  ese token se reemplaza por el acceso protegido. No se enlazan automáticamente
  por email ni se recuperan inscripciones de torneos finalizados sin cuenta.
- **Estadísticas:** resultados oficiales de torneos finalizados, victorias,
  derrotas, empates, puntos, posición, campeonatos, Top 8 y desglose por formato.
  Porcentaje de victorias = victorias / (victorias + derrotas + empates).
- **Logros y experiencia:** XP y rangos privados, insignias desbloqueadas según
  participación verificada y resultados. La tienda verifica presencialmente la
  asistencia a actividades finalizadas sin torneo vinculado desde el detalle
  del evento; puede seleccionar un asistente o ingresarlo por su correo
  verificado. La mera intención no otorga XP.

### Reglas de XP

Desde Administración → Experiencia (`/admin/progresion`), editar los cinco
valores iniciales:

| Concepto | XP inicial |
|---|---:|
| Torneo finalizado con resultado | 100 |
| Cada victoria | 20 |
| Cada empate | 10 |
| Campeón | 50 |
| Asistencia verificada a actividad sin torneo vinculado | 50 |

Cada valor acepta un entero entre cero y un millón, sin escalas predefinidas.
Los cambios recalculan toda la experiencia con la configuración vigente; no hay
puntos duplicados al consultar. Correcciones de resultados o asistencias cambian
los cálculos coherentemente. Los umbrales iniciales son 0, 200, 500, 1000, 2000
y 4000 XP (Aprendiz, Aventurero, Conjurador, Hechicero, Archimago y Leyenda).
La XP no es canjeable ni representa dinero o puntos de fidelización.

No se introducen compras, pagos, reservas, alertas comerciales, puntos
canjeables, búsqueda de compañeros ni colección personal.

## Rutas

- `/mi-posada`: área personal, bienvenida para invitados y cierre de sesión.
- `/mi-posada/ingresar`: formulario de acceso con Google.
- `/api/auth/cliente`: retorno OAuth del cliente.
- `/api/mi-posada`: lectura del propio perfil y listas; las mutaciones requieren
  una sesión verificada, coincidencia de cuenta, validación de datos y mismo origen.
- `/api/mi-posada/jugador`: portal del jugador, acceso a mazos propios y
  mutaciones privadas. Se carga de forma independiente del catálogo público.
- `/torneos/[code]/mi-lista`: enlace recuperable del jugador autenticado.
- `/admin/progresion`: configuración de experiencia.

La identificación de usuarios conserva los UUID de `pdh_users` y no concede
privilegios de administrador. No se modifican los flujos de inscripción a torneos.
La respuesta del área personal no se almacena en caché compartida. Un visitante
sin sesión no consulta PostgreSQL ni el servidor de Neon Auth para estas funciones.

## Migración

`migrations/neon/20261207_mi_posada.sql` crea `pdh_customer_profiles` y
`pdh_customer_items`. Aplicar después de las migraciones existentes. Ambas tablas
son privadas, con RLS habilitada y sin permisos para `pdh_reader`.

Después, aplicar `migrations/neon/20261207_portal_jugador.sql`: añade la
relación de propietario a `pdh_players`, y crea `pdh_customer_decks`,
`pdh_customer_events` y `pdh_xp_rules`, privadas. No asigna dueños a jugadores
históricos. La migración debe existir antes de desplegar la versión del portal.
Se verificó en la rama Neon aislada `pdh-portal-jugador-20261207` y se aplicó
también en `preview`; producción permanece sin cambios.

Se probó en la rama Neon `pdh-mi-posada-20261207` (derivada de `preview`) y
se aplicó también en `preview`. No se aplicó a producción. Antes de un despliegue
de producción, ejecutar el archivo SQL con la conexión directa de esa rama,
comprobar el proveedor Google y los dominios de retorno configurados en Neon Auth.
No versionar ni mostrar credenciales.

Aplicar también `migrations/neon/20261209_commander_personal.sql` antes de
desplegar la versión con Commander. Registra el formato para mazos personales
sin activarlo para lecturas públicas y añade una restricción que impide usarlo
como formato de un torneo. Verificada en `pdh-commander-20261209` y aplicada a
`preview`; pendiente de aplicar en producción.

### Desarrollo local

Durante el trabajo en la rama Git `preview`, usar las conexiones de PostgreSQL
y la URL de Neon Auth de la rama Neon `preview` en `.env.local`.
`NEXT_PUBLIC_APP_URL` debe ser `http://localhost:3000` si se usa el puerto
estándar. Mantener un secreto de cookie distinto del de producción.
Después de cambiar estas variables, reiniciar `pnpm dev` para renovar el pool
de conexiones y volver a iniciar sesión si quedaron cookies de otra rama.

## Pruebas

```sh
pnpm test
pnpm typecheck
pnpm exec eslint app components lib tests proxy.ts
pnpm build
```

La prueba SQL `tests/mi-posada-db.sql` comprueba las consultas, los límites,
los precios vigentes y los permisos sin conservar sus registros de prueba.
La prueba `tests/player-portal-db.sql` verifica la propiedad, unicidad y
versionado de las inscripciones, aislamiento de mazos, asistencias por fecha
y configuración privada de XP, con reversión de todas sus fixtures.

Para ejecutar la prueba de integración Node en una rama nueva y aislada que tenga
la migración aplicada, configurar `DATABASE_URL` únicamente para ese proceso y
`PDH_MI_POSADA_TEST_HOST` con el hostname de dicha conexión. Ejecutar
`pnpm test:mi-posada:neon`. No utilizar esta prueba en producción. Su fixture usa
UUID aleatorios y elimina exclusivamente sus propios registros al finalizar.

Para probar el portal completo en una rama aislada con todas las migraciones,
usar `PDH_PLAYER_PORTAL_TEST_HOST` y `DATABASE_URL` de esa rama, y ejecutar
`pnpm test:portal:neon`. Incluye el flujo real de inscripción y recuperación
de la lista con una respuesta de Scryfall de prueba.

Verificaciones manuales posteriores a un despliegue preview:

1. Navegar sin cuenta; agregar un producto a la lista de consultas y recargar.
2. Iniciar sesión con Google mediante Mi Posada (no mediante la ruta de admin).
3. Confirmar que la consulta local se importó y editar nombre, apodo, avatar e intereses.
4. Agregar favoritos de productos y de singles Pokémon; recargar y comprobar persistencia.
5. Abrir la misma cuenta en otro navegador: comprobar ambas listas y cambios al recuperar el foco.
6. Cerrar sesión, comprobar que desaparecen los datos privados y que sigue funcionando
   el modo de invitado. Una cuenta no autorizada no debe poder entrar a `/admin`.
7. Guardar un evento, marcar intención de asistir y comprobar que no aumenta XP.
8. Guardar un mazo borrador, validar, reutilizarlo en un torneo y comprobar que
   el enlace en Mis torneos se conserva al recargar. Probar la edición con otra
   cuenta (denegada) y el cierre de listas.
9. Registrar resultados como administrador y marcar el torneo finalizado.
   Comprobar estadísticas e insignias. Confirmar asistencia a una actividad
   finalizada desde el administrador.
10. Cambiar las reglas de XP y comprobar el recálculo de la experiencia.
11. En Mis mazos, guardar y validar un mazo Commander, comprobar el total de
    100 cartas incluyendo la zona de mando y confirmar que no aparece entre
    los mazos reutilizables al inscribirse en un torneo de otro formato.
