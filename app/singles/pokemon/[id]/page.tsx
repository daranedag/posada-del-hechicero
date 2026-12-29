import Link from "next/link";
import { notFound } from "next/navigation";
import { BoardGameGallery } from "@/components/board-game-gallery";
import { AddToConsultButton } from "@/components/consult-cart";
import { AddToCartButton } from "@/components/shop/cart";
import { FavoriteButton } from "@/components/mi-posada/favorite-button";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { getPublicPokemonSingle } from "@/lib/data/pokemon-singles";
import { cardLanguages, cardConditions, pokemonSinglesPath } from "@/lib/pokemon-singles";
import { singleShelfItem } from "@/lib/store-showcase";
import { cache } from "react";

export const revalidate = 300;
const load = cache(async (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? getPublicPokemonSingle(id) : null);
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) {
  const card = await load((await params).id);
  return card ? { title: `${card.name} · ${card.set_name}`, alternates: { canonical: `${pokemonSinglesPath}/${card.id}` } } : { title: "Carta no encontrada" };
}
export default async function SinglePage({ params }: Props) {
  const card = await load((await params).id);
  if (!card) notFound();
  const item = singleShelfItem(card);
  const details = [card.name, card.set_name, `#${card.collector_number}`, card.variant, cardLanguages[card.language], card.condition].join(" · ");
  return <section className="pdh-container py-8 sm:py-12">
    <Link href={pokemonSinglesPath} className="text-sm font-bold text-link hover:underline">← Singles Pokémon</Link>
    <article className="mt-6 grid items-start gap-8 lg:grid-cols-2">
      <div className="pdh-panel overflow-hidden"><BoardGameGallery name={details} images={card.image_url ? [card.image_url] : []} /></div>
      <div className="grid gap-4">
        <h1 className="pdh-display-lg">{card.name}</h1>
        <p className="text-muted-foreground">{card.set_name} · #{card.collector_number}</p>
        <div className="flex flex-wrap items-center gap-2"><span className="pdh-product-badge bg-secondary">{item.badge}</span><span className="text-sm text-muted-foreground">{card.stock} en stock</span></div>
        <p className="text-3xl font-bold">{item.price ?? "Consultar precio"}</p>
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-secondary p-4 text-sm">{[["Idioma", cardLanguages[card.language]], ["Condición", cardConditions[card.condition]], ["Variante", card.variant], ["Rareza", card.rarity]].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
        {item.purchasable && <><AddToCartButton item={item.reference} stock={card.stock} selectQuantity /><p className="text-sm text-muted-foreground">Solicita tu pedido sin pagar todavía. Recibirás el enlace de pago si la tienda aprueba el stock. Retiro gratuito en tienda o envío por pagar a todo Chile.</p></>}
        <div className="grid gap-3 sm:grid-cols-2"><InstagramMessageButton secondary={item.purchasable} label="Consultar por Instagram" message={`Hola, quisiera consultar por la carta Pokémon ${details}.`} /><AddToConsultButton item={{ type: "pokemon-single", id: card.id, name: details, kind: "Singles Pokémon", price: item.price }} /><FavoriteButton iconOnly item={item.reference} name={details} /></div>
        {card.description && <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{card.description}</p>}
      </div>
    </article>
  </section>;
}
