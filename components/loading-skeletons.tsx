import { MagicLoadingMessage } from "@/components/magic-loading-message";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`rounded-md bg-muted ${className}`} />;
}

function CardSkeleton({ image = true }: { image?: boolean }) {
  return (
    <div className="pdh-panel min-w-0 overflow-hidden" aria-hidden="true">
      {image && <Bar className="aspect-[4/3] rounded-none" />}
      <div className="grid gap-3 p-4">
        <Bar className="h-3 w-2/3" />
        <Bar className="h-5 w-full" />
        <Bar className="h-3 w-1/2" />
      </div>
    </div>
  );
}

export function PageLoadingSkeleton() {
  return (
    <div className="pdh-container grid gap-7 py-5 sm:py-8" aria-busy="true">
      <div className="pdh-panel grid min-h-[420px] content-center gap-5 overflow-hidden p-6 sm:min-h-[520px] sm:p-12">
        <div className="grid max-w-2xl gap-5 motion-safe:animate-pulse" aria-hidden="true">
          <Bar className="h-4 w-40" />
          <Bar className="h-10 w-4/5 sm:h-14" />
          <Bar className="h-10 w-3/5 sm:h-14" />
          <Bar className="h-4 w-full" />
          <Bar className="h-4 w-3/4" />
          <div className="mt-3 flex gap-3"><Bar className="h-11 w-32" /><Bar className="h-11 w-36" /></div>
        </div>
        <MagicLoadingMessage label="Cargando la Posada del Hechicero" />
      </div>
      <div className="grid grid-cols-2 gap-3 motion-safe:animate-pulse lg:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map(index => <CardSkeleton key={index} image={false} />)}
      </div>
    </div>
  );
}

export function SectionLoadingSkeleton({ kind, id }: { kind: "events" | "catalog" | "singles" | "calendar" | "social"; id?: string }) {
  const labels = { events: "Cargando próximos torneos", catalog: "Cargando la tienda", singles: "Cargando cartas destacadas", calendar: "Cargando el calendario", social: "Cargando publicaciones de Instagram" };
  return (
    <section id={id} aria-busy="true" className="pdh-container scroll-mt-28 grid min-w-0 gap-4 py-8 sm:py-10">
      <div className="grid gap-3 motion-safe:animate-pulse" aria-hidden="true">
        <Bar className="h-4 w-36" />
        <Bar className="h-8 w-2/3 max-w-sm" />
      </div>
      {kind === "calendar" ? (
        <div className="pdh-panel grid min-w-0 gap-2 p-4 motion-safe:animate-pulse" aria-hidden="true">
          <Bar className="mb-2 h-8 w-1/2" />
          <div className="grid grid-cols-7 gap-1">{Array.from({ length: 35 }, (_, index) => <Bar key={index} className="h-12 sm:h-20" />)}</div>
        </div>
      ) : kind === "social" ? (
        <div className="grid gap-4 motion-safe:animate-pulse lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]" aria-hidden="true">
          <div className="pdh-panel grid content-center gap-4 p-6"><Bar className="h-9 w-4/5" /><Bar className="h-4 w-full" /><Bar className="h-4 w-2/3" /><Bar className="mt-3 h-12 w-full" /></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[0, 1, 2].map(index => <CardSkeleton key={index} />)}</div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 motion-safe:animate-pulse sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
          {[0, 1, 2, 3].map(index => <CardSkeleton key={index} image={kind !== "events"} />)}
        </div>
      )}
      <MagicLoadingMessage label={labels[kind]} />
    </section>
  );
}
