import { ProductCatalogPage } from "@/components/product-catalog-page";

export const metadata = {
  title: "Juegos de mesa",
  description: "Explora los juegos de mesa de La Posada del Hechicero en Valdivia y consulta por Instagram.",
};
export const dynamic = "force-dynamic";

export default function BoardGamesPage() {
  return <ProductCatalogPage catalog="juegos-de-mesa" />;
}
