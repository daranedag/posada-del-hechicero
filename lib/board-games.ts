export const boardGameAvailability = {
  disponible: "Disponible",
  agotado: "Agotado",
  por_encargo: "Por encargo",
} as const;

export const boardGameAvailabilityLabels = {
  ...boardGameAvailability,
  preventa: "Preventa",
  consultar: "Consultar disponibilidad",
} as const;

export interface BoardGame {
  id: string;
  name: string;
  players: string | null;
  duration: string | null;
  recommended_age: number | null;
  description: string;
  price_clp: number | null;
  availability: keyof typeof boardGameAvailabilityLabels;
  image_url: string | null;
}
