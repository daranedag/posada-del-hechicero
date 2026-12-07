import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.imprimantes.title,
  description: "Explora los accesorios de imprimantes de Posada del Hechicero en Valdivia.",
  alternates: { canonical: "/accesorios/imprimantes" },
};
export const dynamic = "force-dynamic";

export default function PrinterAccessoriesCatalogPage() {
  return <ProductCatalogPage catalog="imprimantes" />;
}
