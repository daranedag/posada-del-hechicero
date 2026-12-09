import Link from "next/link";
import { CalendarDays, Globe2, Inbox, Layers, LogOut, Plug, Plus, Settings2, Sparkles, ShoppingCart } from "lucide-react";
import { logoutAction } from "@/app/admin/login/actions";
import { adminCatalogPath } from "@/lib/board-games";

export function AdminNav() {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 rounded-xl border border-foreground/10 bg-card p-4 sm:flex-row sm:items-center">
      <Link href="/admin" className="flex items-center gap-3 font-bold"><span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground"><Settings2 className="size-4" /></span>Panel · Posada del Hechicero</Link>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/sitio" className="pdh-button-secondary h-9 px-4"><Globe2 className="size-4" /> Sitio</Link>
        <Link href="/admin/integraciones" className="pdh-button-secondary h-9 px-4"><Plug className="size-4" /> Integraciones</Link>
        <Link href="/admin/progresion" className="pdh-button-secondary h-9 px-4"><Sparkles className="size-4" /> Experiencia</Link>
        <Link href="/admin/eventos" className="pdh-button-secondary h-9 px-4"><CalendarDays className="size-4" /> Eventos</Link>
        <Link href={adminCatalogPath} className="pdh-button-secondary h-9 px-4"><Layers className="size-4" /> Catálogos</Link>
        <Link href="/admin/consultas" className="pdh-button-secondary h-9 px-4"><Inbox className="size-4" /> Consultas</Link>
        <Link href="/admin/pedidos" className="pdh-button-secondary h-9 px-4"><ShoppingCart className="size-4" /> Pedidos</Link>
        <Link href="/admin/torneos/nuevo" className="pdh-button-primary h-9 px-4"><Plus className="size-4" /> Nuevo torneo</Link>
        <form action={logoutAction}><button className="pdh-button-secondary h-9 px-4"><LogOut className="size-4" /> Salir</button></form>
      </div>
    </div>
  );
}
