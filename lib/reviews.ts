// Opiniones públicas del perfil de Google de la Posada, copiadas textualmente.
// Actualizar a mano: la calificación no se sincroniza sola.
export const googleReviews = {
  rating: 4.6,
  count: 74,
  checkedAt: "diciembre de 2026",
  url: "https://www.google.com/maps/search/?api=1&query=Posada%20del%20Hechicero%20An%C3%ADbal%20Pinto%201843%20Valdivia",
  reviews: [
    {
      author: "Nicolás F.",
      text: "He ido tres veces a cosas muy puntuales (comprar challitas de magic) y la atención ha sido excelente, me trataron muy bien y me senti comodo tanto que ni me di cuenta que estuve 1 hora revisando carpetas, muy lindo local, excelentes precios, muy recomendable",
    },
    { author: "Iván G.", text: "Excelente local de juegos, con espacio para jugar y mesas disponibles." },
    { author: "Carlos C.", text: "Excelente atención y disposición de parte de los encargados." },
  ],
} as const;

export function formatRating(rating: number) {
  return rating.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
