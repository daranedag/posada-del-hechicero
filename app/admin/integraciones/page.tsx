import { AdminActionForm } from "@/components/admin-action-form";
import { AtSign, CheckCircle2, ExternalLink, TriangleAlert } from "lucide-react";
import { FormSubmitButton } from "@/components/form-submit-button";
import { requireAdmin } from "@/lib/auth/admin";
import { getShopControl } from "@/lib/data/shop-settings";
import { readInstagramIntegrationStatus } from "@/lib/data/instagram";
import { instagramErrorMessage, instagramUsername } from "@/lib/instagram-integration";
import { formatChileDate } from "@/lib/dates";
import { connectInstagramAction, refreshInstagramAction, toggleShopAction } from "./actions";

export const metadata = { title: "Integraciones" };
export const dynamic = "force-dynamic";

function date(value: string | null) {
  return value ? formatChileDate(value) : "Sin registro";
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireAdmin();
  const [status, { estado }, shop] = await Promise.all([readInstagramIntegrationStatus(), searchParams, getShopControl()]);
  const expired = status?.expired;
  const disconnected = !status?.configured || expired || ["authentication", "permission", "account", "missing_token", "encryption"].includes(status.sync_error ?? "") ||
    (status.managed && !status.encryptionReady);
  const connected = !!status?.last_success_at && !status.sync_error && !disconnected;
  const statusLabel = !status ? "No disponible" : !status.configured ? "Sin configurar" : disconnected ? "Desconectada" : connected ? "Conectada" : status.sync_error ? "Con problemas" : "Pendiente de verificar";
  const success = estado === "actualizado" || estado === "conectado" || estado === "shop-enabled" || estado === "shop-disabled";
  const shopFeedback: Record<string, string> = {
    "shop-enabled": "Compras online habilitadas.",
    "shop-disabled": "Compras online pausadas. Los pedidos ya aprobados siguen su flujo.",
    "shop-error": "No se pudo cambiar el estado de compras. Revisa el estado actual e inténtalo otra vez.",
    "shop-preview": "El control de compras solo puede modificarse en producción.",
    "shop-credentials": "Faltan credenciales de pago, correo o conciliación. No se pueden habilitar las compras.",
  };
  const feedback = (estado && Object.hasOwn(shopFeedback, estado) ? shopFeedback[estado] : undefined) ?? (estado === "actualizado" ? "Publicaciones actualizadas correctamente." : estado === "conectado" ? "Cuenta conectada. Se guardó el token de forma cifrada y se actualizaron las publicaciones." : estado === "token-invalido" ? "Ingresa un token válido, sin espacios ni una URL." : instagramErrorMessage(estado ?? null));
  const syncError = instagramErrorMessage(status?.sync_error ?? null);
  const renewalError = instagramErrorMessage(status?.renewal_error ?? null);

  return <section className="pdh-container min-w-0 py-10 sm:py-14">
    <p className="pdh-kicker">Panel privado</p>
    <h1 className="mt-3 text-4xl">Integraciones</h1>
    <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">Supervisa los servicios externos de la Posada, sus credenciales y la sincronización de contenido.</p>

    {feedback && <p role="status" className={`mt-6 break-words rounded-lg border p-4 text-sm ${success ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/10"}`}>{feedback}</p>}
    <article className="pdh-panel mt-6 grid gap-3 p-5 sm:p-6">
      <h2 className="text-2xl">Mercado Pago y Resend</h2>
      <p className="text-sm text-muted-foreground">Checkout Pro (Orders API) · Aprobación manual y enlace de pago por correo.</p>
      <AdminActionForm action={toggleShopAction} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-background/40 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">Compras online <span className={shop.enabled ? "text-emerald-400" : "text-muted-foreground"}>· {shop.enabled ? "Habilitadas" : "Pausadas"}</span></h3>
          <p className="mt-1 text-sm text-muted-foreground">Pausa nuevas solicitudes y aprobaciones sin interrumpir pagos, reembolsos ni pedidos ya aprobados.</p>
          {!shop.production ? <p className="mt-2 text-xs text-muted-foreground">Modo preview: el interruptor solo se gestiona en producción.</p>
            : !shop.available ? <p role="alert" className="mt-2 text-sm text-destructive">No se pudo leer el control de compras en Neon. Las compras permanecen pausadas.</p>
            : !shop.credentialsReady ? <p className="mt-2 text-sm text-amber-500">Faltan credenciales para habilitar compras.</p> : null}
          {shop.updatedAt && <p className="mt-2 text-xs text-muted-foreground">Última actualización: {date(shop.updatedAt)}</p>}
        </div>
        <input type="hidden" name="enabled" value={String(!shop.requestedEnabled)} />
        <input type="hidden" name="expected" value={String(shop.requestedEnabled)} />
        <button type="submit" role="switch" aria-checked={shop.requestedEnabled} aria-label="Compras online"
          disabled={!shop.production || !shop.available || (!shop.requestedEnabled && !shop.credentialsReady)}
          className={`relative inline-flex h-9 w-16 shrink-0 items-center rounded-full border border-border p-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${shop.requestedEnabled ? "bg-emerald-600" : "bg-muted"}`}>
          <span aria-hidden="true" className={`size-7 rounded-full bg-white shadow transition-transform ${shop.requestedEnabled ? "translate-x-6" : "translate-x-0"}`} />
        </button>
      </AdminActionForm>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {[["Access Token",!!process.env.MERCADO_PAGO_ACCESS_TOKEN],["Firma de notificaciones",!!process.env.MERCADO_PAGO_WEBHOOK_SECRET],["Resend",!!process.env.RESEND_API_KEY && !!process.env.PDH_ORDER_FROM_EMAIL],["Cron de conciliación",!!process.env.CRON_SECRET]].map(([label, ready]) => <div key={String(label)} className="rounded-lg border border-input p-3"><dt className="font-bold">{label}</dt><dd className="text-muted-foreground">{ready ? "Configurado" : "Pendiente"}</dd></div>)}
      </dl>
      <p className="break-all text-xs text-muted-foreground">Webhook: {process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/,"")}/api/compras/webhook · Tópico orders_v2. Las credenciales se gestionan mediante variables privadas de entorno.</p>
    </article>

    <article className="pdh-panel mt-8 grid min-w-0 grid-cols-1 gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-link"><AtSign className="size-6" /></span>
          <div className="min-w-0"><h2 className="text-2xl sm:text-3xl">Instagram</h2><a href={`https://www.instagram.com/${instagramUsername}/`} target="_blank" rel="noreferrer" className="mt-1 flex min-w-0 items-center gap-1 text-sm text-link"><span className="[overflow-wrap:anywhere]">@{instagramUsername}</span><ExternalLink className="size-3 shrink-0" /></a></div>
        </div>
        <span className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold ${connected ? "border-emerald-500/40 bg-emerald-500/10" : "border-amber-500/40 bg-amber-500/10"}`}>
          {connected ? <CheckCircle2 className="size-4 shrink-0" /> : <TriangleAlert className="size-4 shrink-0" />}<span className="min-w-0 break-words">{statusLabel}</span>
        </span>
      </div>

      {!status ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">No pudimos cargar la integración. Comprueba la conexión con Neon y que se haya aplicado la migración.</p> : <>
        <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:grid-cols-4">
          {[
            ["Última sincronización correcta", date(status.last_success_at)],
            ["Último intento de sincronización", date(status.last_attempt_at)],
            ["Publicaciones guardadas", `${status.posts.length} de 3`],
            ["Última renovación del token", date(status.last_renewal_at)],
            ["Vencimiento del token", status.expires_at ? date(status.expires_at) : "Por confirmar con Instagram"],
            ["Último intento de renovación", date(status.last_renewal_attempt_at)],
            ["Credencial", status.managed ? "Cifrada en Neon" : status.configured ? "Variable de entorno (IG_TOKEN)" : "No configurada"],
            ["Renovación automática", status.encryptionReady && status.cronReady && status.configured
              ? status.cronScheduled ? "Configurada · revisión diaria" : "Lista para pruebas manuales (solo se programa en producción)"
              : "Configuración pendiente"],
          ].map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border border-border bg-background/40 p-4"><dt className="text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">{label}</dt><dd className="mt-2 text-sm font-bold leading-5 [overflow-wrap:anywhere]">{value}</dd></div>)}
        </dl>

        {syncError && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm [overflow-wrap:anywhere]"><strong>Último error de sincronización:</strong> {syncError}{status.posts.length > 0 && " El sitio conserva las publicaciones guardadas."}</p>}
        {renewalError && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm [overflow-wrap:anywhere]"><strong>Último error de renovación:</strong> {renewalError}</p>}
        {expired && <p className="rounded-lg border border-destructive/40 p-4 text-sm">El token está vencido. Genera uno nuevo en Meta y guarda la nueva credencial.</p>}
        {(!status.encryptionReady || !status.cronReady) && <p className="rounded-lg border border-amber-500/40 p-4 text-sm [overflow-wrap:anywhere]">Falta configurar {[
          !status.encryptionReady && "IG_TOKEN_ENCRYPTION_KEY", !status.cronReady && "CRON_SECRET",
        ].filter(Boolean).join(" y ")} en las variables privadas del entorno. La renovación automática requiere ambas.</p>}

        <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-border pt-6 md:grid-cols-2">
          <AdminActionForm action={refreshInstagramAction} className="grid min-w-0 grid-cols-1 content-start gap-3 rounded-lg border border-border bg-background/20 p-4 sm:p-5">
            <h3 className="text-xl sm:text-2xl">Sincronizar publicaciones</h3>
            <p className="text-sm leading-6 text-muted-foreground">Consulta las tres últimas publicaciones directamente desde Instagram, sin esperar al intervalo de 15 minutos. Si hay un error, se conserva el contenido anterior.</p>
            <div className="min-w-0"><FormSubmitButton label="Actualizar publicaciones" className="min-w-0 max-w-full whitespace-normal text-center" /></div>
          </AdminActionForm>
          <AdminActionForm action={connectInstagramAction} className="grid min-w-0 grid-cols-1 content-start gap-3 rounded-lg border border-border bg-background/20 p-4 sm:p-5">
            <h3 className="text-xl sm:text-2xl">Conectar o reemplazar token</h3>
            <p className="text-sm leading-6 text-muted-foreground">Genera un token de larga duración para la cuenta profesional en Meta. Solo se guardará si corresponde a la Posada y se pueden obtener publicaciones.</p>
            <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-semibold">Nuevo token de acceso
              <input name="token" type="password" className="pdh-input" required maxLength={4096} autoComplete="off" spellCheck={false} disabled={!status.encryptionReady} placeholder="Pega el token de larga duración" />
            </label>
            {status.encryptionReady ? <div className="min-w-0"><FormSubmitButton label="Validar y conectar" className="min-w-0 max-w-full whitespace-normal text-center" /></div> : <p className="text-xs text-muted-foreground">Configura primero la clave de cifrado para activar este formulario.</p>}
          </AdminActionForm>
        </div>
        {status.posts.length > 0 && <div className="min-w-0 border-t border-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl sm:text-2xl">Últimas publicaciones guardadas</h3>
            <span className="text-xs font-semibold text-muted-foreground">{status.posts.length} de 3</span>
          </div>
          <ul className="mt-4 grid min-w-0 grid-cols-1 gap-3">
            {status.posts.map(post => <li key={post.id} className="flex min-w-0 items-start gap-3 rounded-lg border border-border bg-background/20 p-3 text-sm sm:gap-4 sm:p-4">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-3 whitespace-pre-line font-semibold leading-6 [overflow-wrap:anywhere]">{post.caption || "Publicación de Instagram"}</p>
                <time dateTime={post.timestamp} className="mt-2 block text-xs text-muted-foreground">{date(post.timestamp)}</time>
              </div>
              <a className="grid size-9 shrink-0 place-items-center rounded-md border border-border text-link transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href={post.permalink} target="_blank" rel="noreferrer" aria-label="Abrir publicación en Instagram" title="Abrir publicación en Instagram"><ExternalLink className="size-4" /></a>
            </li>)}
          </ul>
        </div>}
      </>}
    </article>
  </section>;
}
