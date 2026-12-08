import { brand } from "@/lib/brand";

export type FaqItem = { question: string; answer: string };
export type FaqCategory = { id: string; title: string; items: FaqItem[] };

// Solo respuestas respaldadas por la tienda, el manual de marca o el funcionamiento actual del sitio.
// Las respuestas admiten enlaces con el formato [texto](/ruta).
export const faqCategories: FaqCategory[] = [
  {
    id: "tienda",
    title: "La tienda y las compras",
    items: [
      {
        question: "¿Dónde están y cuál es su horario?",
        answer: `Estamos en ${brand.address}. Atendemos de lunes a viernes de 14:30 a 22:00 y los sábados de 12:00 a 20:00. Los domingos está cerrado.`,
      },
      {
        question: "¿Puedo comprar directamente en la web?",
        answer: "La web funciona como catálogo: ahí ves productos, precios y disponibilidad, pero el pago no se hace en línea. Para comprar, envíanos tu consulta por Instagram o visítanos en la tienda y te confirmamos el pedido por escrito.",
      },
      {
        question: "¿Cómo consulto por un producto?",
        answer: "Cada producto tiene el botón «Consultar por Instagram»: copia un mensaje listo y abre nuestro chat. Si te interesan varios, agrégalos a «Mi consulta» y envíanos una sola consulta con toda la lista.",
      },
      {
        question: "¿El stock de la web está actualizado?",
        answer: "Lo actualizamos con frecuencia, pero una unidad puede venderse en la tienda mientras la ves en la web. Por eso confirmamos la disponibilidad al responder tu consulta.",
      },
      {
        question: "¿Qué medios de pago aceptan?",
        answer: "Aceptamos pago electrónico, transferencia y efectivo. El efectivo es solo para compras presenciales en la tienda.",
      },
    ],
  },
  {
    id: "envios",
    title: "Envíos y retiro",
    items: [
      {
        question: "¿Hacen envíos?",
        answer: "Sí, enviamos a todo Chile por pagar, vía Starken o Chilexpress: el costo del envío lo pagas al recibir o al retirar en la sucursal del courier.",
      },
      {
        question: "¿Cuándo despachan mi compra?",
        answer: "Despachamos una vez confirmado el pago. El plazo de entrega depende del courier y del destino, y te compartimos el número de seguimiento cuando lo tengamos.",
      },
      {
        question: "¿Puedo retirar en la tienda?",
        answer: `Sí, puedes retirar tu compra en ${brand.address}, dentro de nuestro horario de atención.`,
      },
      {
        question: "¿Qué hago si mi pedido llega dañado?",
        answer: "Revisa el paquete al recibirlo. Si llega dañado o con productos que no corresponden, escríbenos lo antes posible con fotos del paquete y del contenido para ayudarte.",
      },
    ],
  },
  {
    id: "preventas",
    title: "Preventas",
    items: [
      {
        question: "¿Puedo reservar una preventa?",
        answer: "Sí. Escríbenos por Instagram o pasa por la tienda y reservamos la tuya. Las preventas aparecen en la sección [Preventas](/preventas) y con la etiqueta «Preventa» en el catálogo.",
      },
      {
        question: "¿Cuándo queda confirmada mi reserva?",
        answer: "Cuando recibimos el pago o el abono informado. Sin pago no hay reserva, y las unidades se asignan por orden de confirmación del pago. Las reservas son personales y no se pueden transferir.",
      },
      {
        question: "¿Cuándo llega mi preventa?",
        answer: "Al reservar te informamos la fecha estimada. Esa fecha la fija el fabricante o el distribuidor y puede cambiar; si cambia, te avisamos y tu reserva se mantiene.",
      },
      {
        question: "¿Cuánto tiempo tengo para retirar mi preventa?",
        answer: "Tienes 7 días corridos desde que te avisamos que llegó para pagar el saldo, si lo hay, y retirar o coordinar el envío. Pasado ese plazo, la reserva se anula y el abono no se devuelve.",
      },
      {
        question: "¿Puedo cancelar una preventa?",
        answer: "Si cancelas una reserva confirmada antes de recibir el producto, el abono no se devuelve. Esto no limita tu derecho a retracto: si compraste a distancia, puedes arrepentirte dentro de los 10 días siguientes a la recepción del producto y te devolvemos lo pagado, siempre que esté sin uso y sellado. Revisa los [Términos y condiciones](/terminos-y-condiciones#preventas).",
      },
      {
        question: "¿Qué pasa si la preventa se cancela o no alcanza?",
        answer: "Te devolvemos íntegramente lo que hayas pagado por las unidades que no podamos entregar.",
      },
    ],
  },
  {
    id: "cambios",
    title: "Cambios y devoluciones",
    items: [
      {
        question: "¿Puedo arrepentirme de una compra?",
        answer: "En las compras a distancia (por Instagram, correo o la web) tienes 10 días desde que recibes el producto para retractarte, siempre que esté sin uso, con sus sellos y su embalaje original. Revisa los detalles en nuestros [Términos y condiciones](/terminos-y-condiciones#cambios-devoluciones).",
      },
      {
        question: "¿Qué pasa si un producto viene con una falla?",
        answer: "Tienes garantía legal de 6 meses desde la entrega: puedes elegir entre el cambio, la reparación o la devolución de lo pagado. Escríbenos con tu nombre, el producto y la fecha de compra.",
      },
      {
        question: "¿Puedo cambiar sobres abiertos?",
        answer: "No. El contenido de los sobres es aleatorio, y los sobres, cajas o mazos sellados que se abrieron ya no se consideran sin uso.",
      },
    ],
  },
  {
    id: "singles",
    title: "Singles",
    items: [
      {
        question: "¿Dónde encuentro singles?",
        answer: "Los singles de Pokémon están en esta web, en la sección [Singles Pokémon](/singles/pokemon). Los singles de Magic: The Gathering están en nuestra tienda de Scry.",
      },
      {
        question: "¿Qué significan NM, LP y MP?",
        answer: "Es la condición de la carta. NM (Near Mint) está prácticamente como nueva; LP (Lightly Played) tiene un desgaste leve; MP (Moderately Played) tiene un desgaste visible. La condición aparece en la ficha de cada carta.",
      },
    ],
  },
  {
    id: "torneos",
    title: "Torneos y comunidad",
    items: [
      {
        question: "¿Cómo me inscribo en un torneo?",
        answer: "Revisa el [calendario de actividades](/#calendario). Cuando un torneo tiene inscripción en línea verás el botón «Inscribirme», y desde [Inscribir mazo](/torneos) puedes registrar tu lista.",
      },
      {
        question: "¿Mi lista de mazo es pública?",
        answer: "No. La lista que envías por la web la ven solo el equipo organizador y tú.",
      },
      {
        question: "¿Necesito experiencia para jugar en la Posada?",
        answer: "No. Recibimos tanto a jugadores competitivos como a familias, grupos de amigos y personas que recién entran al hobby.",
      },
      {
        question: "¿Venden productos de Warhammer o de Dungeons & Dragons?",
        answer: "No vendemos productos de Warhammer ni de D&D, y ya no organizamos partidas de D&D. Sí organizamos la Liga de Warhammer 40K.",
      },
    ],
  },
  {
    id: "mi-posada",
    title: "Mi Posada",
    items: [
      {
        question: "¿Qué es Mi Posada?",
        answer: "Es tu espacio personal en la web: guardas favoritos, llevas tu lista de consultas a cualquier dispositivo, agendas eventos, guardas tus mazos y ves tu historial de torneos, estadísticas y experiencia. [Ingresar a Mi Posada](/mi-posada).",
      },
      {
        question: "¿Necesito una cuenta para comprar?",
        answer: "No. Puedes navegar, armar tu consulta y comprar sin registrarte. La cuenta solo agrega comodidades.",
      },
      {
        question: "¿Cómo elimino mi cuenta o mis datos?",
        answer: `Escríbenos a ${brand.email} desde el correo de tu cuenta y la eliminamos. Más detalles en nuestra [Política de privacidad](/politica-de-privacidad#derechos).`,
      },
    ],
  },
];

// Quita el formato de enlaces para el JSON-LD de Google.
export function plainFaqAnswer(answer: string): string {
  return answer.replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1");
}

export function faqItems(): FaqItem[] {
  return faqCategories.flatMap(category => category.items.map(item => ({ question: item.question, answer: plainFaqAnswer(item.answer) })));
}
