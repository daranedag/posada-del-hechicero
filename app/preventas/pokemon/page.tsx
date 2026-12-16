import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata("pokemon");
export const revalidate = 300;

export default function PokemonPreordersPage() {
  return <PreordersCatalog scope="pokemon" />;
}
