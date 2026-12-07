import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.magic.title,
  description: "Sobres, mazos Commander y productos de Magic: The Gathering en Valdivia. Tienda WPN con torneos semanales.",
  alternates: { canonical: "/magic" },
};
export const dynamic = "force-dynamic";

export default function MagicCatalogPage() {
  return <ProductCatalogPage catalog="magic" />;
}
