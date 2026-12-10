import { ProductCatalogPage } from "@/components/product-catalog-page";

export const metadata = {
  title: "Cartas Magic en Valdivia",
  description: "Cartas Magic en Valdivia: sobres, mazos Commander y productos de Magic: The Gathering. Tienda WPN con torneos semanales y envíos a todo Chile.",
  alternates: { canonical: "/magic" },
};
export const dynamic = "force-dynamic";

export default function MagicCatalogPage() {
  return <ProductCatalogPage catalog="magic" />;
}
