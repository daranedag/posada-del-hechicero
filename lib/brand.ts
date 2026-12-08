// Manual de marca v1 · datos oficiales (p. 5).
export const brand = {
  name: "Posada del Hechicero",
  address: "Aníbal Pinto 1843, Local 3, Valdivia",
  maps: "https://maps.google.com/?q=Anibal+Pinto+1843+Local+3+Valdivia",
  hours: "Lunes a viernes 14:30 a 22:00 · Sábado 12:00 a 20:00 · Domingo cerrado",
  schedule: [
    { title: "Lunes a viernes", body: "14:30 a 22:00" },
    { title: "Sábado", body: "12:00 a 20:00" },
    { title: "Domingo", body: "Cerrado" },
  ],
  email: "posada.delhechicero@gmail.com",
  phone: "+56 9 8898 9234",
  // Ficha del Perfil de Negocio de Google (misma URL que lib/reviews.ts).
  googleMapsUrl: "https://www.google.com/maps?cid=1420240674059585960",
  facebookUrl: "https://www.facebook.com/profile.php?id=61582779470656",
  website: "www.posadadelhechicero.cl",
  instagram: "@posada.delhechicero",
  instagramUrl: "https://www.instagram.com/posada.delhechicero/",
  legalName: "Franher SpA",
  // Informado por la tienda (diciembre 2026).
  rut: "77.251.111-6",
  seal: "Tienda WPN",
  description: "Juegos de mesa, TCG y comunidad de jugadores en Valdivia.",
  // Informado por la tienda (diciembre 2026).
  payments: "Pago electrónico, transferencia o efectivo (efectivo solo en la tienda)",
  shipping: "Envíos por pagar a todo Chile vía Starken o Chilexpress",
} as const;

// Correct legacy location claims in editable copy without rewriting stored data.
export function brandCopy(value: string): string {
  return value.replace(/en (?:el coraz[oó]n|pleno centro|el centro) de Valdivia/gi, "en Valdivia");
}


export function initialTheme(preference: string | null): "dark" | "light" {
  return preference === "light" ? "light" : "dark";
}
