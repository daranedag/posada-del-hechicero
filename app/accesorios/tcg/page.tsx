import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.accesorios.title,
  description: "Protectores, carpetas, deck boxes y dados para Magic, Pokémon y más, en Valdivia.",
  alternates: { canonical: "/accesorios/tcg" },
};
export const dynamic = "force-dynamic";

export default function TcgAccessoriesCatalogPage() {
  return <ProductCatalogPage catalog="accesorios" />;
}
