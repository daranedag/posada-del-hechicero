import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.magic.title,
  description: "Explora los productos de Magic: The Gathering de La Posada del Hechicero en Valdivia.",
};
export const dynamic = "force-dynamic";

export default function MagicCatalogPage() {
  return <ProductCatalogPage catalog="magic" />;
}
