import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata("pokemon");
export const dynamic = "force-dynamic";

export default function PokemonPreordersPage() {
  return <PreordersCatalog scope="pokemon" />;
}
