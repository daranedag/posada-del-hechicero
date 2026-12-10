import { ProductCatalogPage } from "@/components/product-catalog-page";

export const metadata = {
  title: "Juegos de mesa en Valdivia",
  description: "Juegos de mesa en Valdivia: familiares, estrategia y party games. Envíos a todo Chile. Posada del Hechicero.",
  alternates: { canonical: "/juegos-de-mesa" },
};
export const dynamic = "force-dynamic";

export default function BoardGamesPage() {
  return <ProductCatalogPage catalog="juegos-de-mesa" />;
}
