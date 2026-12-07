"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clipboard, LoaderCircle, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useMiPosada } from "@/components/mi-posada/provider";
import { portalRequest } from "@/components/mi-posada/portal-client";
import type { DeckSummary } from "@/lib/player-portal";

type Validation = {
  errors?: string[];
  warnings?: string[];
  notFoundCards?: Array<{ name: string; lineNumbers: number[] }>;
  mainCount?: number;
  sideboardCount?: number;
};

type DeckSubmissionProps = {
  code: string;
  formatCode: string;
  ownerId?: string;
  defaults?: { firstName: string; lastName: string; email: string; archetype: string; source: string; deckList: string; editToken?: string; accountEdit?: boolean };
};

export function DeckSubmissionForm(props: DeckSubmissionProps) {
  const {account,status}=useMiPosada();
  if(status==="loading")return <div className="pdh-panel p-6 text-sm text-muted-foreground" aria-busy="true">Preparando la inscripción…</div>;
  if(props.defaults?.accountEdit && account?.userId!==props.ownerId)return <div className="pdh-panel p-6">
    <p className="text-sm">Inicia sesión con la cuenta titular de esta inscripción.</p>
    <Link href={`/mi-posada/ingresar?next=${encodeURIComponent(`/torneos/${props.code}/mi-lista`)}`} className="pdh-button-primary mt-4">Ingresar con Google</Link>
  </div>;
  // Changing identities discards a draft loaded from a different account.
  return <DeckSubmissionFields key={account?.userId ?? "guest"} {...props}/>;
}

function DeckSubmissionFields({
  code,
  formatCode,
  defaults,
}: DeckSubmissionProps) {
  const { account, status } = useMiPosada();
  const accountId = account?.userId;
  const submissionLocked = useRef(false);
  const deckListRef = useRef<HTMLTextAreaElement>(null);
  const [savedDecks, setSavedDecks] = useState<DeckSummary[]>([]);
  const [deckLoading, setDeckLoading] = useState(false);
  const [deckError, setDeckError] = useState("");
  const [selectedDeck, setSelectedDeck] = useState("");
  const [archetype, setArchetype] = useState(defaults?.archetype ?? "");
  const [source, setSource] = useState(defaults?.source ?? "moxfield");
  const [loading, setLoading] = useState(false);
  const [deckList, setDeckList] = useState(defaults?.deckList ?? "");
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [result, setResult] = useState<{ version: number; editUrl: string; linked: boolean; mainCount: number; sideboardCount: number } | null>(null);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    portalRequest(accountId,`format=${encodeURIComponent(formatCode)}`,undefined,controller.signal)
      .then(reply=>setSavedDecks(reply.decks ?? []))
      .catch(()=>{if(!controller.signal.aborted)setDeckError("No pudimos cargar tus mazos guardados.");});
    return ()=>controller.abort();
  },[accountId,formatCode]);

  async function loadSavedDeck() {
    if(!selectedDeck || !accountId || deckLoading) return;
    setDeckLoading(true);setDeckError("");
    try {
      const {deck}=await portalRequest(accountId,`deckId=${encodeURIComponent(selectedDeck)}`);
      if(!deck || deck.formatCode!==formatCode) throw new Error("El formato del mazo no coincide con el torneo.");
      setDeckList(deck.deckList);setArchetype(deck.archetype);setSource(deck.source);
      setValidation(null);setError(null);
    } catch(error) {setDeckError(error instanceof Error?error.message:"No pudimos cargar el mazo.");}
    finally {setDeckLoading(false);}
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionLocked.current) return;
    const formData = new FormData(event.currentTarget);
    submissionLocked.current = true;
    setLoading(true);
    setError(null);
    setValidation(null);
    let succeeded = false;

    try {
      const response = await fetch(`/api/tournaments/${code}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: formData.get("firstName"),
          lastName: formData.get("lastName"),
          email: formData.get("email"),
          archetype: formData.get("archetype"),
          source: formData.get("source"),
          deckList: formData.get("deckList"),
          editToken: defaults?.editToken,
          accountEdit: defaults?.accountEdit,
          expectedUserId: accountId,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "No pudimos guardar la lista.");
        setValidation(payload.validation ?? null);
        return;
      }

      succeeded = true;
      setResult({ version: payload.version, editUrl: payload.editUrl, linked: !!payload.linked, mainCount: payload.validation.mainCount, sideboardCount: payload.validation.sideboardCount });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("No pudimos conectar con el servidor. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
      if (!succeeded) submissionLocked.current = false;
    }
  }

  function selectDeckLine(lineNumber: number) {
    const textarea = deckListRef.current;
    if (!textarea) return;

    const lines = deckList.split("\n");
    const start = lines.slice(0, lineNumber - 1).reduce((length, line) => length + line.length + 1, 0);
    const end = start + (lines[lineNumber - 1]?.replace(/\r$/, "").length ?? 0);
    textarea.focus();
    textarea.setSelectionRange(start, end);
  }

  const notFoundCards = validation?.notFoundCards ?? [];
  const notFoundMessages = new Set(notFoundCards.map(({ name }) => `No encontramos la carta "${name}" en Scryfall.`));
  const otherValidationErrors = validation?.errors?.filter((item) => !notFoundMessages.has(item)) ?? [];

  if (result) {
    return (
      <div className="pdh-panel p-7 sm:p-10">
        <span className="grid size-12 place-items-center rounded-full bg-emerald-100 text-emerald-800"><CheckCircle2 className="size-6" /></span>
        <h2 className="mt-6 text-4xl">Lista #{result.version} recibida.</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Validamos {result.mainCount} cartas en el mazo principal y {result.sideboardCount} en el sideboard.</p>
        <div className="mt-7 rounded-xl border border-copper/30 bg-secondary/60 p-5">
          <p className="text-sm font-bold">{result.linked ? "Tu inscripción está vinculada a Mi Posada" : "Guarda este enlace privado"}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{result.linked ? "Puedes recuperar este enlace desde Mis torneos en cualquier dispositivo. Debes iniciar sesión con tu cuenta y editar antes del cierre de listas." : "Te permite reemplazar tu lista hasta el cierre de inscripciones. No lo compartas con otros jugadores. Si tienes una cuenta, puedes vincularlo desde Mis torneos mientras la recepción siga abierta."}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input readOnly value={result.editUrl} className="pdh-input min-w-0 flex-1" />
            <button type="button" onClick={() => navigator.clipboard.writeText(result.editUrl)} className="pdh-button-secondary"><Clipboard className="size-4" /> Copiar</button>
          </div>
          <Link href="/mi-posada?seccion=torneos" className="mt-4 inline-block text-sm font-bold text-link hover:underline">Ir a Mis torneos</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="pdh-panel p-6 sm:p-8">
      <div className="mb-5 rounded-lg border border-input bg-secondary/30 p-4 text-sm">
        {account ? <p>{defaults?.editToken ? "Estás editando con un enlace privado de invitado. Puedes vincularlo a tu cuenta desde Mis torneos." : <>Tu inscripción quedará asociada a <strong>{account.email}</strong>. Podrás recuperar el enlace en <Link href="/mi-posada?seccion=torneos" className="font-bold text-link underline">Mis torneos</Link>.</>}</p> :
          status === "loading" ? <p>Comprobando tu sesión.</p> : <p>Puedes inscribirte sin cuenta o <Link href={`/mi-posada/ingresar?next=${encodeURIComponent(`/torneos/${code}`)}`} className="font-bold text-link underline">iniciar sesión</Link> para recuperar tu inscripción más adelante.</p>}
        {account && <div className="mt-3 grid gap-2">
          <label className="pdh-label">Reutilizar un mazo guardado ({formatCode})</label>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Mazo guardado" className="pdh-input min-w-0 flex-1" value={selectedDeck} onChange={e=>setSelectedDeck(e.target.value)}>
              <option value="">Seleccionar mazo</option>{savedDecks.map(deck=><option value={deck.id} key={deck.id}>{deck.name}</option>)}
            </select>
            <button className="pdh-button-secondary" type="button" onClick={()=>void loadSavedDeck()} disabled={!selectedDeck || deckLoading}>Cargar mazo</button>
          </div>
          <p className="text-xs text-muted-foreground">La copia inscrita se valida nuevamente y no cambia al editar tu biblioteca.</p>
          {deckError && <p role="alert" className="text-sm text-destructive">{deckError}</p>}
        </div>}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="grid gap-2"><span className="pdh-label">Nombre</span><input name="firstName" required maxLength={80} defaultValue={defaults?.firstName} className="pdh-input" autoComplete="given-name" /></label>
        <label className="grid gap-2"><span className="pdh-label">Apellido</span><input name="lastName" required maxLength={120} defaultValue={defaults?.lastName} className="pdh-input" autoComplete="family-name" /></label>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="grid gap-2"><span className="pdh-label">Email <span className="font-normal text-muted-foreground">{account && !defaults?.editToken ? "(cuenta verificada)" : "(opcional)"}</span></span>{account && !defaults?.editToken ? <input key="account" name="email" type="email" value={account.email} readOnly className="pdh-input" /> : <input key="guest" name="email" type="email" defaultValue={defaults?.email} className="pdh-input" autoComplete="email" />}</label>
        <label className="grid gap-2"><span className="pdh-label">Origen de la lista</span><select name="source" value={source} onChange={e=>setSource(e.target.value)} className="pdh-input"><option value="moxfield">Moxfield</option><option value="manabox">ManaBox</option><option value="arena">MTG Arena</option><option value="mtgo">MTGO / MTGTop8</option><option value="plain-text">Texto simple</option><option value="other">Otro</option></select></label>
      </div>
      <label className="mt-5 grid gap-2">
        <span className="pdh-label">Arquetipo del Deck</span>
        <input name="archetype" required maxLength={120} value={archetype} onChange={e=>setArchetype(e.target.value)} className="pdh-input" placeholder="Ej.: Rakdos Midrange, Mono Red Aggro, Azorius Control" />
      </label>
      <label className="mt-5 grid gap-2">
        <span className="pdh-label">Decklist</span>
        <textarea
          ref={deckListRef}
          name="deckList"
          required
          minLength={20}
          maxLength={100000}
          value={deckList}
          onChange={(event) => setDeckList(event.target.value)}
          aria-invalid={notFoundCards.length > 0}
          aria-describedby={notFoundCards.length ? "decklist-card-errors" : undefined}
          className={cn(
            "min-h-[380px] w-full rounded-xl border border-input bg-background p-4 font-mono text-sm leading-6 outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20",
            notFoundCards.length && "border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20 dark:bg-red-950/10",
          )}
          placeholder={"Deck\n4 Opt (XLN) 65\n4 Consider\n...\n\nSideboard\n2 Negate\n..."}
        />
      </label>

      {!!notFoundCards.length && (
        <div id="decklist-card-errors" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-5 text-red-950 dark:border-red-900 dark:bg-red-950/30 dark:text-red-100" role="alert">
          <p className="flex items-center gap-2 font-bold"><ShieldAlert className="size-5" /> {notFoundCards.length === 1 ? "Hay una carta que debes corregir" : `Hay ${notFoundCards.length} cartas que debes corregir`}</p>
          <p className="mt-2 text-sm leading-5">Tu decklist se conservó completa. Selecciona una línea para ir directamente a la carta.</p>
          <ul className="mt-4 grid gap-3">
            {notFoundCards.map((card) => (
              <li key={card.name} className="rounded-lg border border-red-200 bg-white/70 p-3 dark:border-red-900 dark:bg-red-950/30">
                <p className="font-mono text-sm font-bold">{card.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {card.lineNumbers.length ? card.lineNumbers.map((lineNumber) => (
                    <button key={lineNumber} type="button" onClick={() => selectDeckLine(lineNumber)} className="rounded-full border border-red-300 px-3 py-1 text-xs font-bold transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:border-red-800 dark:hover:bg-red-900/50">
                      Ir a la línea {lineNumber}
                    </button>
                  )) : <span className="text-xs">Busca este nombre en la lista.</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (!notFoundCards.length || otherValidationErrors.length > 0) && (
        <div className="mt-5 rounded-xl border border-red-300 bg-red-50 p-5 text-red-950">
          <p className="flex items-center gap-2 font-bold"><ShieldAlert className="size-5" /> {error}</p>
          {!!otherValidationErrors.length && <ul className="mt-3 grid gap-2 pl-5 text-sm leading-5">{otherValidationErrors.map((item) => <li key={item} className="list-disc">{item}</li>)}</ul>}
        </div>
      )}

      <div className="mt-6 flex flex-col justify-between gap-4 border-t border-foreground/10 pt-6 sm:flex-row sm:items-center">
        <p className="max-w-lg text-xs leading-5 text-muted-foreground">Al enviar, la lista se contrasta carta por carta con Scryfall y las reglas del formato. Una lista ilegal no se guarda.</p>
        <button type="submit" disabled={loading || deckLoading || status==="loading"} className="pdh-button-primary shrink-0 disabled:cursor-wait disabled:opacity-60">{loading ? <LoaderCircle className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}{loading ? "Validando..." : defaults ? "Guardar nueva version" : "Validar e inscribir"}</button>
      </div>
    </form>
  );
}
