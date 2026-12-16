import { PokemonSinglesContent, pokemonSinglesMetadata } from "@/components/pokemon-singles-content";
import { parseCardFilters, type CardSearchParams } from "@/lib/pokemon-singles";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CardSearchParams> }) {
  return pokemonSinglesMetadata(parseCardFilters(await searchParams));
}

export default async function FilteredPokemonSingles({ searchParams }: { searchParams: Promise<CardSearchParams> }) {
  return <PokemonSinglesContent filters={parseCardFilters(await searchParams)} />;
}
