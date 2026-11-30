import { ProductCatalogPage } from "@/components/product-catalog-page";
import { productCatalogs } from "@/lib/board-games";

export const metadata = {
  title: productCatalogs.pokemon.title,
  description: "Explora los productos de Pokémon de La Posada del Hechicero en Valdivia.",
};
export const dynamic = "force-dynamic";

export default function PokemonCatalogPage() {
  return <ProductCatalogPage catalog="pokemon" />;
}
