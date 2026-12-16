import { ProductCatalogPage } from "@/components/product-catalog-page";

export const metadata = {
  title: "Cartas Pokémon en Valdivia",
  description: "Cartas Pokémon en Valdivia: sobres, cajas y mazos de Pokémon TCG. Retiro en tienda y envíos a todo Chile. Posada del Hechicero.",
  alternates: { canonical: "/pokemon" },
};
export const revalidate = 300;

export default function PokemonCatalogPage() {
  return <ProductCatalogPage catalog="pokemon" />;
}
