"use client";

import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMiPosada } from "./provider";
import { itemKey, safeCustomerReturn, type ItemReference } from "@/lib/mi-posada";

export function FavoriteButton({ item, name, className = "", iconOnly = false }: {
  item: ItemReference; name: string; className?: string; iconOnly?: boolean;
}) {
  const { account, status, busy, mutate } = useMiPosada();
  const router = useRouter();
  const selected = !!account?.favorites.some(favorite => itemKey(favorite) === itemKey(item));
  const label = selected ? "Quitar de favoritos" : "Guardar en favoritos";
  function toggle() {
    if (!account) {
      const next = safeCustomerReturn(window.location.pathname + window.location.search);
      router.push(`/mi-posada/ingresar?next=${encodeURIComponent(next)}`);
      return;
    }
    void mutate({ action: "item", list: "favorite", item, saved: !selected });
  }
  return <button type="button" aria-label={`${label}: ${name}`} title={account ? label : "Inicia sesión para guardar favoritos"}
    aria-pressed={selected} disabled={busy || status === "loading"}
    onClick={toggle}
    className={`${iconOnly ? "grid size-9 shrink-0 place-items-center rounded-full border border-input bg-card text-foreground hover:bg-secondary" : "pdh-button-secondary"} disabled:opacity-50 ${className}`}>
    <Heart aria-hidden="true" className={`size-4 shrink-0 ${selected ? "fill-brand-plum text-brand-plum dark:fill-brand-lavender dark:text-brand-lavender" : ""}`} />
    {!iconOnly && label}
  </button>;
}
