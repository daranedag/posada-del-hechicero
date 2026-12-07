import { notFound, redirect } from "next/navigation";
import { DeckSubmissionForm } from "@/components/deck-submission-form";
import { getCustomerIdentity } from "@/lib/auth/customer";
import { getOwnedTournamentDeck } from "@/lib/data/player-portal";
import { tournamentEditHref } from "@/lib/player-portal";
import { formatChileDate } from "@/lib/dates";
import Link from "next/link";

export const metadata = {title:"Mi inscripción",robots:{index:false,follow:false}};
export const dynamic = "force-dynamic";

export default async function MyTournamentDeckPage({params}: {params:Promise<{code:string}>}) {
  const {code} = await params;
  const identity = await getCustomerIdentity();
  if (!identity) redirect(`/mi-posada/ingresar?next=${encodeURIComponent(`/torneos/${encodeURIComponent(code)}/mi-lista`)}`);
  const deck = await getOwnedTournamentDeck(identity.id,code);
  if (!deck) notFound();
  return <section className="pdh-container py-12 sm:py-16">
    <Link href="/mi-posada?seccion=torneos" className="text-sm font-bold text-link hover:underline">← Volver a Mis torneos</Link>
    <div className="mb-7 mt-5 max-w-3xl">
      <p className="pdh-kicker">Mi inscripción · Versión {deck.version}</p>
      <h1 className="mt-3 text-4xl">{deck.name}</h1>
      <p className="mt-3 text-sm text-muted-foreground">Cierre de listas: {formatChileDate(deck.deadline)}. Este enlace está protegido por tu cuenta de Google.</p>
    </div>
    {tournamentEditHref(deck.code,deck.status,deck.deadline) ? <DeckSubmissionForm code={deck.code} formatCode={deck.formatCode} ownerId={identity.id}
      defaults={{firstName:deck.firstName,lastName:deck.lastName,email:identity.email,archetype:deck.archetype ?? "",source:deck.source,deckList:deck.deckList,accountEdit:true}} /> :
      <div className="pdh-panel p-6"><h2 className="text-2xl">La recepción de listas está cerrada.</h2><p className="mt-2 text-sm text-muted-foreground">Esta es la última versión que inscribiste.</p><pre className="mt-5 max-h-[30rem] overflow-auto whitespace-pre-wrap rounded-lg bg-secondary p-4 text-sm">{deck.deckList}</pre></div>}
  </section>;
}
