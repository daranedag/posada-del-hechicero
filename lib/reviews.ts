// Opiniones públicas de 5 estrellas del perfil de Google de la Posada, copiadas
// textualmente (revisadas en Google Maps el 5-12-2026). Solo se publican opiniones
// de 5 estrellas. Actualizar a mano: la calificación no se sincroniza sola.
export const googleReviews = {
  rating: 4.6,
  count: 74,
  checkedAt: "diciembre de 2026",
  url: "https://www.google.com/maps?cid=1420240674059585960",
  reviews: [
    {
      author: "Nicolás F.",
      text: "He ido tres veces a cosas muy puntuales (comprar challitas de magic) y la atención ha sido excelente, me trataron muy bien y me senti comodo tanto que ni me di cuenta que estuve 1 hora revisando carpetas, muy lindo local, excelentes precios, muy recomendable",
    },
    {
      author: "Duan G.",
      text: "El mejor lugar para venir a jugar juegos de mesa y jugar magic el vendedor es muy lindo y agradable. Me gusta especialmente cuando vengo a cambiar cartas porque todos me tratan muy muy muy bien excelente servicio, si pudiera darle más estrellas le daría 1000",
    },
    {
      author: "Marcia H.",
      text: "Lugar acogedor para los jugadores, ambiente tranquilo donde se aprecia mucha camaradería, con reglas de convivencia explícitas, a la venta artículos variados para diferentes juegos.",
    },
    {
      author: "Sixto V.",
      text: "Lugar con un catálogo muy completo de juegos de mesa, bien cuidado estéticamente y con una excelente atención al público. Muy recomendado. 10/10",
    },
    {
      author: "Rodolfo P.",
      text: "Excelente lugar para comprar juegos de mesa. Muy bien atendido. También posibilidad de jugar con otras personas. Cuentan con mesas y snacks para comer. Además te recomiendan juegos si andas medio perdido. Lo recomiendo.",
    },
    {
      author: "Carlos B.",
      text: "Espectacular la tienda, me han ayudado a armar mis barajas incluso, bien agradable la atención, recomendada",
    },
  ],
} as const;

export function formatRating(rating: number) {
  return rating.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
