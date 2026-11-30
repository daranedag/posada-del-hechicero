import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.accesorios.title,
  description: "Explora los accesorios de La Posada del Hechicero en Valdivia.",
};
export const dynamic = "force-dynamic";

export default function AccessoriesCatalogPage() {
  return <ProductCatalogPage catalog="accesorios" />;
}
