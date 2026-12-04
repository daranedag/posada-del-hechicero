import Link from "next/link";
import { adminCatalogHref, productCatalogKeys, productCatalogs, type ProductCatalogKey } from "@/lib/board-games";
import { adminPokemonSinglesPath } from "@/lib/pokemon-singles";

export function AdminCatalogNav({ current }: { current: ProductCatalogKey | "pokemon-singles" }) {
  const links = [
    ...productCatalogKeys.map(key => ({ key, href: adminCatalogHref(key), label: productCatalogs[key].title })),
    { key: "pokemon-singles", href: adminPokemonSinglesPath, label: "Singles Pokémon" },
  ];
  return (
    <nav aria-label="Catálogos del panel" className="mt-5 flex flex-wrap gap-2">
      {links.map(({ key, href, label }) => <Link key={key} href={href} aria-current={key === current ? "page" : undefined} className={key === current ? "pdh-button-primary" : "pdh-button-secondary"}>{label}</Link>)}
    </nav>
  );
}
