"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import { Trash2 } from "lucide-react";
import { useActionState, useId, useRef } from "react";
import { deleteBoardGameAction } from "@/app/admin/juegos-de-mesa/actions";
import { productCatalogs, type AdminBoardGame, type ProductCatalogKey } from "@/lib/board-games";

export function BoardGameDelete({ game, catalog }: {
  game: Pick<AdminBoardGame, "id" | "name" | "version" | "reserved_stock">;
  catalog: ProductCatalogKey;
}) {
  const { item, title } = productCatalogs[catalog];
  const [state, action, pending] = useActionState(deleteBoardGameAction, { message: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  if (game.reserved_stock > 0) return <p className="text-xs font-semibold text-muted-foreground">No se puede eliminar: {game.reserved_stock} unidades reservadas.</p>;

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="pdh-button-secondary h-9 border-destructive/40 bg-destructive/10 px-4 text-destructive hover:border-destructive hover:bg-destructive/20">
        <Trash2 aria-hidden="true" className="size-4" /> Eliminar {item}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-input bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/60">
        <h3 id={titleId} className="text-3xl">¿Eliminar {item}?</h3>
        <p id={descriptionId} className="mt-3 break-words text-sm leading-6">
          <strong>{game.name}</strong> se eliminará del catálogo de {title}. Esta acción es permanente.
        </p>
        <AdminActionForm action={action} className="mt-5">
          <input type="hidden" name="catalog" value={catalog} />
          <input type="hidden" name="id" value={game.id} />
          <input type="hidden" name="version" value={game.version} />
          {state.message && <p role="alert" className="mb-4 text-sm font-semibold text-destructive">{state.message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()}
              className="pdh-button-secondary h-9 px-4 disabled:opacity-50">
              Cancelar
            </button>
            <button type="submit" name="confirmation" value="delete" disabled={pending}
              className="pdh-button-primary h-9 bg-destructive px-4 text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50">
              {pending ? "Eliminando…" : "Confirmar eliminación"}
            </button>
          </div>
        </AdminActionForm>
      </dialog>
    </>
  );
}
