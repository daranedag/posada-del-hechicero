import { brand } from "@/lib/brand";

// Fecha visible en ambos documentos. Actualízala cada vez que cambie el texto.
export const legalUpdatedAt = "2026-12-09";

export type LegalBlock = string | { list: string[] };
export type LegalSection = { id: string; title: string; body: LegalBlock[] };
export type LegalDocument = { title: string; kicker: string; intro: string; sections: LegalSection[] };

export type RichSegment = { text: string; href?: string };

// Convierte "[texto](/ruta)" en segmentos enlazables; el resto queda como texto plano.
export function richText(value: string): RichSegment[] {
  const segments: RichSegment[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ text: value.slice(last, index) });
    segments.push({ text: match[1], href: match[2] });
    last = index + match[0].length;
  }
  if (last < value.length) segments.push({ text: value.slice(last) });
  return segments;
}

export function formatLegalDate(isoDate: string): string {
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${isoDate}T12:00:00Z`));
}

const contact = `[${brand.email}](mailto:${brand.email})`;

export const termsDocument: LegalDocument = {
  title: "Términos y condiciones",
  kicker: "Información legal",
  intro: `Estas condiciones explican cómo funcionan las consultas, compras, preventas, envíos, torneos y cuentas de ${brand.name}. Las escribimos en simple para que sepas qué esperar de nosotros y qué esperamos de ti.`,
  sections: [
    {
      id: "quienes-somos",
      title: "Quiénes somos",
      body: [
        `${brand.name} es el nombre de fantasía de ${brand.legalName}, RUT ${brand.rut}, tienda de juegos de mesa y juegos de cartas coleccionables ubicada en ${brand.address}.`,
        `Puedes contactarnos por Instagram ([${brand.instagram}](${brand.instagramUrl})), al correo ${contact} o en la tienda, en nuestro horario de atención.`,
      ],
    },
    {
      id: "alcance",
      title: "Alcance y aceptación",
      body: [
        `Estos términos se aplican al uso de ${brand.website}, a las compras que acuerdes con nosotros por Instagram, correo o en la tienda, a las preventas, a los torneos y eventos, y a las cuentas de Mi Posada.`,
        "Al hacer una compra, reservar una preventa, inscribirte en un torneo o crear una cuenta, aceptas estas condiciones. Si algo no te queda claro, escríbenos antes de comprar.",
      ],
    },
    {
      id: "como-comprar",
      title: "Cómo se realiza una compra",
      body: [
        "La web funciona como catálogo: muestra productos, precios y disponibilidad, pero no procesa pagos en línea. Para comprar, envíanos tu consulta con el botón «Consultar por Instagram» o con tu lista de «Mi consulta», o visítanos en la tienda.",
        "Te confirmaremos por escrito, en el mismo canal, los productos, el precio total, el medio de pago y la forma de entrega. La compra queda cerrada cuando confirmamos la recepción del pago.",
      ],
    },
    {
      id: "precios-stock",
      title: "Precios y disponibilidad",
      body: [
        "Los precios están en pesos chilenos e incluyen impuestos. El costo del envío no está incluido.",
        "Actualizamos el stock con frecuencia, pero una misma unidad puede venderse en la tienda mientras la ves en la web. Por eso la disponibilidad se confirma al responder tu consulta. Si un producto se agota después de que pagaste, te devolvemos el total o te ofrecemos una alternativa, según prefieras.",
        "Si un precio aparece con un error evidente, te avisaremos antes de cerrar la venta.",
      ],
    },
    {
      id: "pagos",
      title: "Medios de pago",
      body: [
        `Aceptamos ${brand.payments.charAt(0).toLowerCase()}${brand.payments.slice(1)}.`,
        "Al pagar por transferencia, envíanos el comprobante por el mismo canal donde hiciste tu pedido para poder confirmarlo.",
      ],
    },
    {
      id: "envios",
      title: "Envíos y retiro en tienda",
      body: [
        `${brand.shipping}. El costo del envío lo pagas al recibir o al retirar en la sucursal del courier.`,
        "Despachamos una vez confirmado el pago. El plazo de entrega depende del courier y del destino; te compartiremos el número de seguimiento cuando lo tengamos.",
        `También puedes retirar tu compra en la tienda, en ${brand.address}.`,
        "Al recibir, revisa el paquete. Si llega dañado o con productos que no corresponden, escríbenos lo antes posible con fotos del paquete y del contenido para ayudarte con el reclamo.",
      ],
    },
    {
      id: "preventas",
      title: "Preventas",
      body: [
        "Una preventa es la reserva de un producto que todavía no se lanza. Al reservar te informaremos el precio, el monto a pagar o abonar, la fecha estimada y, si existe, el límite de unidades por persona.",
        {
          list: [
            "La reserva queda confirmada solo cuando recibimos el pago o el abono informado. Sin pago no hay reserva, y las unidades se asignan por orden de confirmación del pago.",
            "Las reservas son personales: no se pueden transferir, revender ni cambiar por otro producto.",
            "Las fechas de lanzamiento las fija el fabricante o el distribuidor y pueden cambiar. Un cambio de fecha no anula la reserva; te avisaremos de la nueva fecha.",
            "Cuando llegue tu preventa te avisaremos. Tienes 7 días corridos desde ese aviso para pagar el saldo, si lo hay, y retirar o coordinar el envío. Pasado ese plazo, la reserva se anula y las unidades quedan disponibles para la venta.",
            "Si cancelas una reserva confirmada antes de recibir el producto, o si se anula por no pagar o retirar a tiempo, el abono no se devuelve.",
            "Esto no limita tu derecho a retracto: si compraste a distancia (por Instagram, correo o la web), puedes arrepentirte dentro de los 10 días siguientes a la recepción del producto y te devolvemos lo pagado, siempre que esté sin uso, con sus sellos y su embalaje original. Lo explicamos en [Cambios, devoluciones y garantía](#cambios-devoluciones).",
            "Si el producto se cancela o recibimos menos unidades de las reservadas, te devolveremos íntegramente lo que hayas pagado por las unidades que no podamos entregar.",
          ],
        },
      ],
    },
    {
      id: "cambios-devoluciones",
      title: "Cambios, devoluciones y garantía",
      body: [
        "Respetamos los derechos que te otorga la Ley 19.496 sobre Protección de los Derechos de los Consumidores.",
        {
          list: [
            "Garantía legal: si un producto nuevo presenta una falla o defecto, dentro de los 6 meses siguientes a la entrega puedes elegir entre su cambio, su reparación o la devolución de lo pagado.",
            "Derecho a retracto: en las compras a distancia (por Instagram, correo o la web) puedes arrepentirte dentro de los 10 días siguientes a la recepción del producto. El producto debe estar sin uso, con sus sellos y su embalaje original.",
            "Los sobres, cajas y mazos sellados que se hayan abierto no se consideran sin uso. El contenido de los sobres es aleatorio y no admite cambios.",
            "Las cartas sueltas (singles) se venden en la condición indicada en su ficha (por ejemplo NM o LP). Revísala antes de comprar.",
          ],
        },
        `Para iniciar un cambio, una devolución o un reclamo, escríbenos por Instagram o a ${contact} con tu nombre, el producto y la fecha de compra.`,
      ],
    },
    {
      id: "torneos-eventos",
      title: "Torneos y eventos",
      body: [
        "Cada torneo informa su formato, valor de inscripción, horario y premios en el calendario. Podemos ajustar la estructura o los premios si la cantidad de participantes lo requiere; te lo informaremos al comenzar el evento.",
        "Los torneos de Magic: The Gathering y Pokémon TCG siguen las reglas oficiales de sus organizadores. Si envías tu lista por la web, la ven solo el equipo organizador y tú.",
        "Esperamos un trato respetuoso hacia los demás jugadores, el staff y las instalaciones. Podemos pedir que se retire quien no respete estas normas, sin devolución de la inscripción.",
        "En algunos eventos tomamos fotos para nuestras redes sociales. Si prefieres no aparecer, avísale al staff.",
      ],
    },
    {
      id: "mi-posada",
      title: "Cuentas de Mi Posada",
      body: [
        "Mi Posada es opcional: puedes consultar y comprar sin cuenta. Para ingresar usamos tu cuenta de Google con correo verificado; mantén esa cuenta segura, porque es tu forma de acceso.",
        "La experiencia, los rangos y las insignias son un reconocimiento de la comunidad. No tienen valor en dinero, no se pueden canjear ni transferir, y podemos ajustar sus reglas.",
        "Podemos suspender una cuenta que se use para suplantar a otra persona, alterar resultados o afectar el funcionamiento del sitio.",
        `Si quieres cerrar tu cuenta y eliminar sus datos, escríbenos a ${contact}. Revisa también nuestra [Política de privacidad](/politica-de-privacidad).`,
      ],
    },
    {
      id: "propiedad-intelectual",
      title: "Marcas e imágenes",
      body: [
        "Magic: The Gathering es una marca de Wizards of the Coast. Pokémon es una marca de Nintendo, Creatures y Game Freak, licenciada por The Pokémon Company. Las demás marcas pertenecen a sus respectivos dueños. Vendemos sus productos, pero no somos esas empresas.",
        "Las imágenes de productos son referenciales. El logo, los textos y el diseño de este sitio pertenecen a la Posada del Hechicero.",
      ],
    },
    {
      id: "enlaces",
      title: "Sitios externos",
      body: [
        "Algunos enlaces llevan a servicios de terceros, como Instagram, Google o nuestra tienda de singles de Magic en Scry. Cada uno tiene sus propias condiciones y políticas de privacidad.",
      ],
    },
    {
      id: "cambios",
      title: "Cambios a estos términos",
      body: [
        "Podemos actualizar estas condiciones. La fecha de la última actualización aparece al inicio de esta página. Los cambios no afectan las compras ni las reservas ya confirmadas.",
      ],
    },
    {
      id: "ley-aplicable",
      title: "Ley aplicable y reclamos",
      body: [
        "Estos términos se rigen por las leyes de Chile. Si tienes un problema, escríbenos primero: queremos resolverlo contigo.",
        "También puedes presentar un reclamo ante el Servicio Nacional del Consumidor en [sernac.cl](https://www.sernac.cl).",
      ],
    },
  ],
};

export const privacyDocument: LegalDocument = {
  title: "Política de privacidad",
  kicker: "Información legal",
  intro: `Aquí explicamos qué datos personales recibimos, para qué los usamos y cómo puedes ejercer tus derechos. Pedimos solo lo necesario y nunca vendemos tus datos.`,
  sections: [
    {
      id: "responsable",
      title: "Responsable de tus datos",
      body: [
        `${brand.legalName} (${brand.name}), RUT ${brand.rut}, con domicilio en ${brand.address}, es responsable del tratamiento de los datos descritos aquí. Para cualquier consulta sobre privacidad escríbenos a ${contact}.`,
        "Aplicamos la Ley 19.628 sobre Protección de la Vida Privada. Cuando entre en vigencia la Ley 21.719 (actualmente fijada para el 15 de octubre de 2027) actualizaremos esta política.",
      ],
    },
    {
      id: "datos",
      title: "Qué datos recibimos",
      body: [
        {
          list: [
            "Consultas y compras: lo que nos escribes por Instagram, correo o en la tienda, y los datos que nos entregas para coordinar el pago y el envío (nombre, teléfono, dirección o sucursal del courier).",
            "Formulario de contacto: no se guarda en nuestros servidores. Prepara tu mensaje y abre Instagram para que tú lo envíes.",
            "Inscripción en torneos: nombre, apellido, correo (opcional si no tienes cuenta), la lista de tu mazo y sus versiones, y los resultados del torneo.",
            "Mi Posada: el nombre y el correo verificado de tu cuenta de Google; el apodo, el avatar y los intereses que elijas; tus favoritos y tu lista de consultas; los eventos que agendes y tu asistencia; tus mazos guardados, tu historial de torneos, estadísticas y experiencia.",
            "Datos técnicos: los registros básicos que genera cualquier visita a un sitio web (por ejemplo, dirección IP y navegador), usados por nuestro proveedor de hosting para la seguridad y el funcionamiento del sitio.",
          ],
        },
        "No pedimos ni guardamos datos de tarjetas ni claves bancarias, y no te pedimos tu contraseña de Google.",
      ],
    },
    {
      id: "usos",
      title: "Para qué los usamos",
      body: [
        {
          list: [
            "Responder tus consultas y gestionar compras, reservas, envíos, cambios y garantías.",
            "Organizar torneos: inscripción, revisión de listas, emparejamientos y resultados.",
            "Hacer funcionar Mi Posada: tu perfil, favoritos, agenda, mazos, estadísticas y experiencia.",
            "Mantener la seguridad del sitio y prevenir abusos.",
            "Medir las visitas a las páginas públicas del sitio con Metricool para entender su uso y mejorarlo.",
            "Cumplir obligaciones legales, como las tributarias.",
          ],
        },
        "No usamos tus datos para publicidad de terceros ni creamos perfiles para vendértelos a otros.",
      ],
    },
    {
      id: "terceros",
      title: "Con quién los compartimos",
      body: [
        "No vendemos ni arrendamos tus datos. Solo trabajamos con proveedores que necesitamos para operar:",
        {
          list: [
            "Vercel, que aloja el sitio web.",
            "Metricool, que registra la página pública visitada y obtiene el país de la visita a partir de la dirección IP para generar estadísticas de uso.",
            "Neon, que aloja nuestra base de datos en servidores ubicados en São Paulo, Brasil.",
            "Google, que verifica tu identidad cuando ingresas a Mi Posada.",
            "Instagram (Meta), cuando nos escribes por ese canal.",
            "Starken o Chilexpress, cuando te enviamos una compra.",
            "Scryfall, que recibe solo los nombres de las cartas para validar tus mazos, nunca tus datos personales.",
          ],
        },
        "También podemos entregar datos cuando una autoridad competente lo exija conforme a la ley.",
      ],
    },
    {
      id: "almacenamiento-local",
      title: "Cookies y almacenamiento del navegador",
      body: [
        "Usamos cookies y almacenamiento local para que el sitio funcione:",
        {
          list: [
            "Una cookie de sesión cuando ingresas a Mi Posada, para mantenerte conectado.",
            "Tu preferencia de tema claro u oscuro y tu lista de «Mi consulta», guardadas en tu propio navegador.",
          ],
        },
        "No usamos cookies de publicidad. Utilizamos el código de seguimiento de Metricool para la analítica de las páginas públicas, sin cookies. Puedes borrar los datos almacenados desde la configuración de tu navegador; el sitio seguirá funcionando, pero tendrás que volver a ingresar.",
      ],
    },
    {
      id: "conservacion",
      title: "Cuánto tiempo los guardamos",
      body: [
        "Los datos de tu cuenta se mantienen mientras la uses. Si nos pides eliminarla, borramos tu perfil, favoritos, consultas, mazos y agenda.",
        "Los resultados de torneos ya jugados forman parte del historial de cada evento; si cierras tu cuenta, los desvinculamos de ella. Los datos de compras se conservan el tiempo que exige la ley.",
      ],
    },
    {
      id: "seguridad",
      title: "Cómo los protegemos",
      body: [
        "Usamos conexiones cifradas (HTTPS), accesos restringidos a la base de datos y controles para que cada persona vea solo su propia información. Solo el equipo de la tienda autorizado puede administrar el sitio.",
      ],
    },
    {
      id: "derechos",
      title: "Tus derechos",
      body: [
        "Puedes pedirnos en cualquier momento, sin costo:",
        {
          list: [
            "Acceso: saber qué datos tenemos sobre ti y para qué los usamos.",
            "Rectificación: corregir datos inexactos o incompletos. Tu perfil también lo puedes editar en Mi Posada.",
            "Cancelación o eliminación: borrar tus datos cuando ya no sean necesarios o retires tu consentimiento.",
            "Bloqueo u oposición: suspender un uso determinado de tus datos.",
          ],
        },
        `Escríbenos a ${contact} desde el correo asociado a tu cuenta, o indícanos cómo identificarte. Te responderemos dentro de 2 días hábiles, como establece la Ley 19.628.`,
      ],
    },
    {
      id: "menores",
      title: "Menores de edad",
      body: [
        "Recibimos con gusto a jugadores de todas las edades. Si eres menor de 14 años, pide a tu madre, padre o tutor que cree tu cuenta o te inscriba en los torneos.",
      ],
    },
    {
      id: "cambios",
      title: "Cambios a esta política",
      body: [
        "Si cambiamos la forma en que usamos tus datos, actualizaremos esta página y su fecha. Si el cambio es importante, también lo avisaremos en el sitio.",
        "Revisa además nuestros [Términos y condiciones](/terminos-y-condiciones).",
      ],
    },
  ],
};
