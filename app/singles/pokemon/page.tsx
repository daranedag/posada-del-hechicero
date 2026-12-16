import { PokemonSinglesContent, pokemonSinglesMetadata } from "@/components/pokemon-singles-content";
import { parseCardFilters } from "@/lib/pokemon-singles";

const filters = parseCardFilters({});
export const metadata = pokemonSinglesMetadata(filters);
export const revalidate = 120;

export default function PokemonSinglesPage() {
  return <PokemonSinglesContent filters={filters} />;
}
