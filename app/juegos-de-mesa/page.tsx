import Image from "next/image";
import { Dice5 } from "lucide-react";
import { InstagramMessageButton } from "@/components/instagram-message-button";
import { boardGameAvailabilityLabels, type BoardGame } from "@/lib/board-games";
import { getBoardGames } from "@/lib/data/board-games";

export const metadata = {
  title: "Juegos de mesa",
  description: "Explora los juegos de mesa de La Posada del Hechicero en Valdivia y consulta por Instagram.",
};
export const dynamic = "force-dynamic";

const price = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" });
const availabilityClass = {
  disponible: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  agotado: "bg-secondary text-secondary-foreground",
  por_encargo: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  preventa: "bg-secondary text-secondary-foreground",
  consultar: "bg-secondary text-secondary-foreground",
};

function GameCard({ game }: { game: BoardGame }) {
  return (
    <article className="pdh-panel flex h-full flex-col overflow-hidden">
      <div className="relative grid aspect-[4/3] place-items-center bg-secondary">
        {game.image_url ? (
          <Image src={game.image_url} alt="" fill sizes="(min-width: 1280px) 370px, (min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw"
            className="object-contain p-3" />
        ) : <Dice5 aria-hidden="true" className="size-12 text-muted-foreground" />}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${availabilityClass[game.availability]}`}>
          {boardGameAvailabilityLabels[game.availability]}
        </span>
        <h2 className="break-words text-3xl leading-none">{game.name}</h2>
        <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {game.players && <div><dt className="text-muted-foreground">Jugadores</dt><dd className="font-bold">{game.players}</dd></div>}
          {game.duration && <div><dt className="text-muted-foreground">Duración</dt><dd className="font-bold">{game.duration}</dd></div>}
          {game.recommended_age !== null && <div><dt className="text-muted-foreground">Edad recomendada</dt><dd className="font-bold">{game.recommended_age}+ años</dd></div>}
        </dl>
        <p className="break-words text-sm leading-6 text-muted-foreground">{game.description}</p>
        <div className="mt-auto grid gap-3 pt-1">
          {game.price_clp !== null && <p className="text-lg font-extrabold">{price.format(game.price_clp)}</p>}
          <InstagramMessageButton label="Consultar" accessibleLabel={`Consultar por ${game.name} en Instagram`}
            message={`Hola, quisiera consultar por el juego de mesa «${game.name}». ¿Me pueden contar sobre su disponibilidad?`} />
        </div>
      </div>
    </article>
  );
}

export default async function BoardGamesPage() {
  const { games, error } = await getBoardGames();

  return (
    <section className="pdh-container py-12 sm:py-16">
      <h1 className="text-5xl sm:text-6xl">Juegos de mesa</h1>
      {error ? (
        <p role="alert" className="pdh-panel mt-7 p-6">No pudimos cargar el catálogo. Inténtalo nuevamente en un momento.</p>
      ) : games.length ? (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map(game => <li key={game.id} className="min-w-0"><GameCard game={game} /></li>)}
        </ul>
      ) : (
        <p className="pdh-panel mt-7 p-6 text-muted-foreground">Todavía no hay juegos publicados en el catálogo.</p>
      )}
    </section>
  );
}
