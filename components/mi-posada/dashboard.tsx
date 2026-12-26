"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, ChevronDown, ChartColumn, CalendarDays, Check, ClipboardList, Heart, Layers, LogOut, Package, RefreshCw, Sparkles, Trophy, UserRound } from "lucide-react";
import Image from "@/components/site-image";
import { AddToConsultButton, ConsultList } from "@/components/consult-cart";
import { CustomerAvatar } from "./avatar";
import { FavoriteButton } from "./favorite-button";
import { useMiPosada } from "./provider";
import { avatars, interests, itemKey, type CustomerAccount, type CustomerProfile } from "@/lib/mi-posada";
import { PlayerPortalPanel } from "./player-portal";

const panels = [
  { id: "perfil", label: "Mi perfil", icon: UserRound },
  { id: "favoritos", label: "Mis favoritos", icon: Heart },
  { id: "consultas", label: "Mi lista de consultas", icon: ClipboardList },
  { id: "eventos", label: "Mis eventos", icon: CalendarDays },
  { id: "mazos", label: "Mis mazos", icon: Layers },
  { id: "torneos", label: "Mis torneos", icon: Trophy },
  { id: "estadisticas", label: "Estadísticas", icon: ChartColumn },
  { id: "logros", label: "Logros y experiencia", icon: Sparkles },
] as const;
export type MiPosadaPanelId = typeof panels[number]["id"];
const panelGroups: { label: string; ids: MiPosadaPanelId[] }[] = [
  { label: "Compras", ids: ["favoritos", "consultas"] },
  { label: "Juego organizado", ids: ["eventos", "mazos", "torneos", "estadisticas", "logros"] },
  { label: "Cuenta", ids: ["perfil"] },
];

function ProfileForm({ account }: { account: CustomerAccount }) {
  const { busy, mutate } = useMiPosada();
  const [draft, setDraft] = useState<CustomerProfile>(account.profile);
  const [saved, setSaved] = useState(false);
  function update<K extends keyof CustomerProfile>(key: K, value: CustomerProfile[K]) {
    setDraft(profile => ({ ...profile, [key]: value }));
    setSaved(false);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(await mutate({ action: "profile", profile: draft }));
  }
  return <form onSubmit={save} className="grid gap-7">
    <div className="grid gap-5 sm:grid-cols-2">
      <label className="pdh-label">Nombre
        <input className="pdh-input mt-2" name="displayName" autoComplete="name" required maxLength={80} value={draft.displayName} onChange={e => update("displayName", e.target.value)} />
      </label>
      <label className="pdh-label">Apodo (opcional)
        <input className="pdh-input mt-2" name="nickname" autoComplete="nickname" maxLength={40} value={draft.nickname} placeholder="Tu nombre en el gremio" onChange={e => update("nickname", e.target.value)} />
      </label>
      <label className="pdh-label sm:col-span-2">Correo de tu cuenta
        <input className="pdh-input mt-2 opacity-75" type="email" name="email" autoComplete="email" readOnly value={account.email} />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">Administrado por tu cuenta de Google.</span>
      </label>
    </div>
    <fieldset>
      <legend className="text-base font-bold">Elige tu avatar</legend>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">Un símbolo para representar tu aventura.</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {(Object.entries(avatars) as [CustomerProfile["avatar"], string][]).map(([value, label]) =>
          <label key={value} className={`grid cursor-pointer focus-within:ring-2 focus-within:ring-ring justify-items-center gap-2 rounded-lg border p-2 text-center text-xs transition hover:bg-secondary ${draft.avatar === value ? "border-primary bg-secondary" : "border-input"}`}>
            <input className="sr-only" type="radio" name="avatar" value={value} checked={draft.avatar === value} onChange={() => update("avatar", value)} />
            <CustomerAvatar avatar={value} name={draft.displayName} className="!size-10 !text-sm" />
            <span>{label}</span>
          </label>)}
      </div>
    </fieldset>
    <fieldset>
      <legend className="text-base font-bold">Mis intereses</legend>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">Selecciona lo que más disfrutas de la Posada.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.entries(interests) as [CustomerProfile["interests"][number], string][]).map(([value, label]) =>
          <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg border border-input bg-card p-3 text-sm font-semibold hover:bg-secondary">
            <input type="checkbox" className="size-4 accent-primary" checked={draft.interests.includes(value)} onChange={e => update("interests", e.target.checked ? [...draft.interests, value] : draft.interests.filter(item => item !== value))} />
            {label}
          </label>)}
      </div>
    </fieldset>
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={busy} className="pdh-button-primary disabled:opacity-50">{busy ? "Guardando…" : "Guardar perfil"}</button>
      {saved && <span role="status" className="flex items-center gap-2 text-sm font-bold text-success"><Check className="size-4" /> Perfil guardado</span>}
    </div>
    <p className="text-xs text-muted-foreground">Tus datos e intereses no se publican en la web.</p>
  </form>;
}

function Favorites({ account }: { account: CustomerAccount }) {
  if (!account.favorites.length) return <div className="grid justify-items-center gap-4 rounded-lg border border-dashed border-input p-8 text-center">
    <Heart className="size-10 text-ornament" aria-hidden="true" /><h3 className="text-xl">Aún no hay tesoros guardados</h3>
    <p className="max-w-md text-sm text-muted-foreground">Toca el corazón de tus productos o cartas favoritas para encontrarlos aquí.</p>
    <Link href="/buscar" className="pdh-button-secondary">Explorar catálogo <ArrowRight className="size-4" /></Link>
  </div>;
  return <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {account.favorites.map(item => <li key={itemKey(item)} className="pdh-panel flex min-w-0 flex-col gap-3 overflow-hidden p-3">
      <div className="flex items-start gap-3">
        <div className="relative grid aspect-square w-20 shrink-0 place-items-center rounded-lg bg-secondary">
          {item.image ? <Image src={item.image} alt={item.name} fill sizes="80px" className="object-contain p-1" /> : <Package className="size-6 text-muted-foreground" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{item.kind}</p>
          <h3 className="mt-1 break-words text-sm leading-5">{item.href ? <Link href={item.href} prefetch={false} className="hover:text-link hover:underline">{item.name}</Link> : item.name}</h3>
          <p className="mt-1 text-sm font-bold">{item.price ?? "Consultar precio"}</p>
          <p className="text-xs text-muted-foreground">{item.availability}</p>
        </div>
        <FavoriteButton item={item} name={item.name} iconOnly />
      </div>
      {item.href && <AddToConsultButton item={item} className="mt-auto w-full px-2 text-xs" />}
    </li>)}
  </ul>;
}

export function MiPosadaDashboard({initialPanel="perfil"}:{initialPanel?:MiPosadaPanelId}) {
  const { account, status, notice, busy, refresh, mutate } = useMiPosada();
  const router = useRouter();
  const panel = initialPanel;
  if (status === "loading") return <section className="pdh-container py-16" aria-busy="true">
    <div className="pdh-panel max-w-3xl animate-pulse space-y-4 p-8"><div className="h-6 w-32 rounded bg-secondary" /><div className="h-10 w-3/4 rounded bg-secondary" /><p className="text-sm text-muted-foreground">Preparando tu rincón en la Posada…</p></div>
  </section>;
  if (status === "error") return <section className="pdh-container py-16"><div className="pdh-panel max-w-xl p-8">
    <h1 className="text-3xl">No pudimos abrir Mi Posada</h1>
    <p role="alert" className="mt-3 text-sm text-muted-foreground">{notice}</p>
    <p className="mt-2 text-sm text-muted-foreground">Puedes volver a comprobar tu sesión o ingresar nuevamente con Google.</p>
    <div className="mt-5 flex flex-wrap gap-3">
      <Link href="/mi-posada/ingresar" className="pdh-button-primary">Ingresar con Google <ArrowRight className="size-4" /></Link>
      <button type="button" onClick={() => void refresh()} className="pdh-button-secondary"><RefreshCw className="size-4" /> Reintentar</button>
    </div>
  </div></section>;
  if (!account) return <section className="pdh-container py-12 sm:py-16"><div className="pdh-art pdh-starfield grid gap-7 rounded-xl bg-brand-night p-7 text-brand-parchment sm:p-10 lg:grid-cols-[1.25fr_1fr] lg:items-center">
    <div><Sparkles className="size-9 text-brand-lavender" /><p className="mt-5 text-xs font-bold uppercase tracking-widest text-brand-lavender">Tu rincón en el gremio</p>
      <h1 className="mt-3 pdh-display-xl">Mi Posada</h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-brand-parchment/90">Cada aventurero merece su propio rincón. Crea tu perfil, reúne tus favoritos y consulta tus productos desde cualquier dispositivo.</p>
      <Link href={`/mi-posada/ingresar?next=${encodeURIComponent(`/mi-posada?seccion=${initialPanel}`)}`} className="pdh-button-secondary mt-6">Ingresar con Google <ArrowRight className="size-4" /></Link></div>
    <div className="grid gap-3">{panels.map(({ label, icon: Icon }) => <div key={label} className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/5 p-4 font-bold"><Icon className="size-5 text-brand-lavender" />{label}</div>)}</div>
  </div></section>;
  async function logout() {
    if (await mutate({ action: "logout" })) router.refresh();
  }
  const displayName = account.profile.nickname || account.profile.displayName;
  const panelNavigation = (
      <nav aria-label="Mi Posada" className="pdh-panel grid h-fit gap-4 p-3">
        {panelGroups.map(group => <div key={group.label}>
          <p className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{group.label}</p>
          {group.label === "Compras" && <Link href="/compras" className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-foreground hover:bg-secondary"><Package aria-hidden="true" className="size-4" />Mis pedidos</Link>}
          {group.ids.map(id => {
            const { label, icon: Icon } = panels.find(item => item.id === id)!;
            return <Link key={id} href={`/mi-posada?seccion=${id}`} scroll={false} prefetch={false} aria-current={panel === id ? "page" : undefined}
              className={`flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-bold ${panel === id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"}`}>
              <span className="flex items-center gap-2"><Icon className="size-4 shrink-0" aria-hidden="true" />{label}</span>
              {["favoritos","consultas","eventos"].includes(id) && <span className="rounded-full bg-background/15 px-2 tabular-nums">{id === "favoritos" ? account.favorites.length : id === "eventos" ? account.eventChoices.length : account.consult.length}</span>}
            </Link>;
          })}
        </div>)}
      </nav>
  );
  return <section className="pdh-container py-10 sm:py-14">
    <div className="pdh-art pdh-starfield flex flex-wrap items-center justify-between gap-5 rounded-xl bg-brand-night p-6 text-brand-parchment sm:p-8">
      <div className="flex min-w-0 items-center gap-4">
        <CustomerAvatar avatar={account.profile.avatar} name={account.profile.displayName} className="!size-16 !text-2xl sm:!size-20" />
        <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-widest text-brand-lavender">Mi Posada</p><h1 className="mt-2 break-words text-3xl sm:text-4xl">¡Hola, {displayName}!</h1><p className="mt-2 text-sm text-brand-parchment/80">Tu aventura continúa aquí.</p></div>
      </div>
      <button onClick={() => void logout()} disabled={busy} className="pdh-button-secondary text-xs disabled:opacity-50"><LogOut className="size-4" /> Cerrar sesión</button>
    </div>
    <div className="mt-7 grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <div className="lg:hidden">
        <details className="group rounded-lg border border-border bg-card">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            <span><span className="block text-xs font-normal text-muted-foreground">Sección de Mi Posada</span>{panels.find(item => item.id === panel)?.label}</span>
            <ChevronDown aria-hidden="true" className="size-5 shrink-0 group-open:rotate-180" />
          </summary>
          {panelNavigation}
        </details>
      </div>
      <div className="hidden lg:block">{panelNavigation}</div>
      <div className="pdh-panel min-w-0 p-5 sm:p-7">
        <div className="mb-6 border-b border-border pb-4">
          <h2 className="text-2xl">{panels.find(item => item.id === panel)?.label}</h2>
        </div>
        {notice && panel !== "consultas" && <p role="status" className="mb-4 rounded-lg border border-input bg-secondary p-3 text-sm">{notice}</p>}
        {panel === "perfil" && <ProfileForm key={account.userId} account={account} />}
        {panel === "favoritos" && <Favorites account={account} />}
        {panel === "consultas" && <ConsultList />}
        {panel !== "perfil" && panel !== "favoritos" && panel !== "consultas" && <PlayerPortalPanel key={account.userId} userId={account.userId} panel={panel} />}
      </div>
    </div>
  </section>;
}
