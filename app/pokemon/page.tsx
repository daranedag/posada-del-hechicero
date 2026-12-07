import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.pokemon.title,
  description: "Sobres, cajas y mazos de Pokémon TCG en Valdivia. Envíos a todo Chile.",
  alternates: { canonical: "/pokemon" },
};
export const dynamic = "force-dynamic";

export default function PokemonCatalogPage() {
  return <ProductCatalogPage catalog="pokemon" />;
}
