import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { ChevronRight, CreditCard, MapPin, Store, Truck } from "lucide-react";
import { BoardGameGallery } from "@/components/board-game-gallery";
import { AddToConsultButton } from "@/components/consult-cart";
import { AddToCartButton } from "@/components/shop/cart";
import { canBuy } from "@/lib/shop";
import { FavoriteButton } from "@/components/mi-posada/favorite-button";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { JsonLd } from "@/components/json-ld";
import { ProductShelf } from "@/components/product-shelf";
import { boardGameAvailabilityLabels, productCatalogs, purchaseAvailability } from "@/lib/board-games";
import { brand } from "@/lib/brand";
import { getRelatedProducts, getPublicProduct } from "@/lib/data/board-games";
import { catalogForProduct, formatClp, productHref, productIdFromParam, productShelfItems } from "@/lib/store-showcase";
import { productJsonLd } from "@/lib/structured-data";
import { productMetaDescription, productMetaTitle } from "@/lib/seo";

export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

const loadProduct = cache(async (slug: string) => {
  const id = productIdFromParam(slug);
  if (!id) return null;
  const product = await getPublicProduct(id);
  if (!product) return null;
  const catalog = catalogForProduct(product.category, product.game_system);
  return catalog ? { product, catalog } : null;
});

const availabilityClass = {
  disponible: "bg-secondary text-success",
  agotado: "bg-secondary text-destructive",
  por_encargo: "bg-secondary text-link",
  preventa: "bg-brand-plum text-white",
  consultar: "bg-secondary text-secondary-foreground",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await loadProduct((await params).slug);
  if (!found) return { title: "Producto no encontrado" };
  const { product, catalog } = found;
  const description = productMetaDescription(product.description, product.name, productCatalogs[catalog].title);
  const canonical = productHref(product);
  return {
    title: productMetaTitle(product.name),
    description,
    alternates: { canonical },
    openGraph: { title: product.name, description, url: canonical, siteName: brand.name, locale: "es_CL", images: product.images.slice(0, 1), type: "website" },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const found = await loadProduct(slug);
  if (!found) notFound();
  const { product, catalog } = found;
  const canonical = productHref(product);
  if (`/producto/${slug}` !== canonical) permanentRedirect(canonical);

  const { title, href, item, gameSystem } = productCatalogs[catalog];
  const availability = purchaseAvailability(product.availability, product.stock, product.price_clp);
  const price = product.price_clp && product.price_clp > 0 ? formatClp(product.price_clp) : null;
  const isBoardGame = catalog === "juegos-de-mesa";
  const productLabel = isBoardGame ? "juego de mesa" : gameSystem ? `${item} de ${title}` : item;
  const games = await getRelatedProducts(catalog, product.id);
  const related = productShelfItems({ [catalog]: games }, 10);

  return (
    <>
      <JsonLd data={productJsonLd(product, canonical, availability, catalog)} />
      <nav aria-label="Ruta de navegación" className="pdh-container pt-6 text-sm">
        <ol className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
          <li><Link href="/" className="hover:text-foreground hover:underline">Inicio</Link></li>
          <li aria-hidden="true"><ChevronRight className="size-3.5" /></li>
          <li><Link href={href} className="hover:text-foreground hover:underline">{title}</Link></li>
          <li aria-hidden="true"><ChevronRight className="size-3.5" /></li>
          <li aria-current="page" className="line-clamp-1 text-foreground">{product.name}</li>
        </ol>
      </nav>

      <article className="pdh-container grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12 lg:py-12">
        <div className="pdh-panel overflow-hidden lg:sticky lg:top-28 lg:self-start">
          <BoardGameGallery name={product.name} images={product.images} />
        </div>

        <div className="grid content-start gap-5">
          <div className="pdh-heading-rule">
            <p className="pdh-kicker">{title}</p>
            <h1 className="mt-3 pdh-display-lg">{product.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {product.recent && <span className="pdh-product-badge bg-brand-gold text-brand-night">Recién agregado</span>}
            <span className={`pdh-product-badge ${availabilityClass[availability]}`}>{boardGameAvailabilityLabels[availability]}</span>
          </div>
          <p className="text-3xl font-bold tabular-nums">{price ?? "Consultar precio"}</p>
          {product.stock !== null && product.stock > 0 && (
            <p className="text-sm text-muted-foreground">Stock: {product.stock} {product.stock === 1 ? "unidad" : "unidades"}</p>
          )}

          {isBoardGame && (product.players || product.duration || product.recommended_age !== null) && (
            <dl className="grid grid-cols-3 gap-3">
              {product.players && <div className="rounded-lg bg-secondary p-3"><dt className="text-xs text-muted-foreground">Jugadores</dt><dd className="mt-1 font-bold">{product.players}</dd></div>}
              {product.duration && <div className="rounded-lg bg-secondary p-3"><dt className="text-xs text-muted-foreground">Duración</dt><dd className="mt-1 font-bold">{product.duration}</dd></div>}
              {product.recommended_age !== null && <div className="rounded-lg bg-secondary p-3"><dt className="text-xs text-muted-foreground">Edad</dt><dd className="mt-1 font-bold">{product.recommended_age}+ años</dd></div>}
            </dl>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {canBuy(product.price_clp, product.stock, availability) && <><AddToCartButton item={{type:"product",id:product.id}} stock={product.stock!} selectQuantity className="sm:col-span-2" /><p className="text-sm text-muted-foreground sm:col-span-2">Solicita tu pedido sin pagar todavía. La tienda verifica el stock y te envía el enlace de pago si lo aprueba. Retiro gratuito en tienda o envío por pagar a todo Chile con Starken o Chilexpress.</p></>}
            <InstagramMessageButton secondary={canBuy(product.price_clp, product.stock, availability)} label="Consultar por Instagram" accessibleLabel={`Consultar por ${product.name} en Instagram`}
              message={`Hola, quisiera consultar por el ${productLabel} «${product.name}». ¿Me pueden contar sobre su disponibilidad?`} />
            <AddToConsultButton className="self-start" item={{ id: product.id, name: product.name, kind: title, price }} />
            <FavoriteButton item={{ type: "product", id: product.id }} name={product.name} className="sm:col-span-2" />
          </div>

          {product.description && (
            <section aria-labelledby="descripcion" className="pdh-panel p-5 sm:p-6">
              <h2 id="descripcion" className="text-lg">Descripción</h2>
              <p className="mt-3 whitespace-pre-line break-words text-sm leading-7 text-muted-foreground">{product.description}</p>
            </section>
          )}

          <ul className="grid gap-3 text-sm sm:grid-cols-2">
            <li className="flex items-start gap-3 rounded-lg border border-border p-4">
              <Store className="mt-0.5 size-5 shrink-0 text-ornament" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block font-bold">Retiro en tienda</span><span className="text-muted-foreground">{brand.address}</span></span>
            </li>
            <li className="flex items-start gap-3 rounded-lg border border-border p-4">
              <Truck className="mt-0.5 size-5 shrink-0 text-ornament" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block font-bold">Envíos a todo Chile</span><span className="text-muted-foreground">Por pagar, vía Starken o Chilexpress.</span></span>
            </li>
            <li className="flex items-start gap-3 rounded-lg border border-border p-4">
              <CreditCard className="mt-0.5 size-5 shrink-0 text-ornament" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block font-bold">Medios de pago</span><span className="text-muted-foreground">Pago electrónico, transferencia o efectivo (solo en tienda).</span></span>
            </li>
            <li className="flex items-start gap-3 rounded-lg border border-border p-4">
              <MapPin className="mt-0.5 size-5 shrink-0 text-ornament" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block font-bold">Horario</span><span className="text-muted-foreground">{brand.hours}</span></span>
            </li>
          </ul>
        </div>
      </article>

      <ProductShelf id="relacionados" kicker={title} title="También te puede interesar"
        description={`Más ${productCatalogs[catalog].items} disponibles en la Posada.`}
        items={related} viewAll={{ href, label: `Ver ${title}` }} />
    </>
  );
}
