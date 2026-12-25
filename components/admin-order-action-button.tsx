"use client";

import { HeaderTooltip } from "@/components/header-tooltip";
import { LoaderCircle, Search } from "lucide-react";
import { useFormStatus } from "react-dom";

const explanations = {
  "receipt": "Reintenta enviar la confirmación de recepción. No aprueba ni cobra el pedido.",
  "approve": "Reserva las unidades y prepara el enlace de pago para enviarlo al cliente. No realiza un cobro.",
  "decline": "Cierra la solicitud sin cobrar y comunica el motivo al cliente.",
  "refresh": "Consulta el estado de Mercado Pago, actualiza el pedido y reintenta las comunicaciones pendientes cuando corresponde.",
  "fulfill": "Comprueba nuevamente el pago antes de registrar la entrega física al cliente.",
  "deny-cancel": "Rechaza la solicitud de cancelación del cliente, conserva el pedido y notifica el motivo.",
  "refund": "Verifica el pago y solicita la devolución total. No libera automáticamente la reserva.",
  "cancel": "Intenta cancelar el pedido. Solo libera el stock si se verifica que no hubo cobro.",
  "search-payment": "Busca una orden existente por referencia del pedido, sin crear otro cobro.",
  "recover": "Comprueba la orden con el ID indicado y la asocia si corresponde al pedido.",
  "cancel-no-payment": "Cancelación excepcional: exige evidencia externa y repite la búsqueda antes de liberar la reserva.",
  "close-expired": "Cierra un pedido vencido que Mercado Pago ya no encuentra. Exige evidencia y repite la consulta antes de liberar la reserva.",
  "restock-refund": "Comprueba el reembolso total y libera las unidades confirmadas físicamente en tienda.",
} as const;

export function AdminOrderActionButton({ action, label, className, disabled, submitAction }: {
  action: keyof typeof explanations;
  label: string;
  className: string;
  disabled?: boolean;
  submitAction?: "refresh" | "fulfill";
}) {
  const description = explanations[action];
  const { pending } = useFormStatus();
  return <HeaderTooltip label={disabled ? "Acción no disponible. Revisa la configuración de compras. " + description : description}>
    <button type="submit" name={submitAction ? "action" : undefined} value={submitAction} disabled={disabled || pending} aria-busy={pending} title={disabled ? description : undefined} className={`${className} disabled:opacity-50`}>
      {pending ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : action === "search-payment" && <Search className="size-4" aria-hidden="true" />}{pending ? "Procesando…" : label}
    </button>
  </HeaderTooltip>;
}
