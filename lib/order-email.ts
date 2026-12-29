import { brand } from "@/lib/brand";
import { clp, orderNumber } from "@/lib/shop";
import { checkoutUrl } from "@/lib/shop-payment";
import type { ShopOrder } from "@/lib/data/shop";
import { isShipping, shippingTotalLabel, type OrderDelivery } from "@/lib/shipping";

type EmailKind = "request" | "approval_pending" | "approved" | "declined" | "cancelled" | "receipt";
type EmailOrder = Pick<ShopOrder, "id" | "customer_name" | "customer_email" | "customer_phone" | "items" | "total_clp" | "pickup_details" | "decision_note" | "accepted_at" | "paid_at" | "terms_version" | "terms_snapshot"> & OrderDelivery;

// The website's dark theme and official brand tokens (app/globals.css).
export const color = { background: "#0F0A24", card: "#1C1338", surface: "#2A1D4F", border: "#3D2C66", text: "#F6F0FA", muted: "#B9ABD3", gold: "#E2B860", yellow: "#EBC534", ink: "#140B2E", lavender: "#C7A6F2", success: "#4FD1A5", alert: "#F07A8C" };
const bodyFont = "Inter, Arial, Helvetica, sans-serif";
const displayFont = "'Anantason Expanded', 'Archivo Black', 'Arial Black', Arial, sans-serif";
// Keep images public and accessible even when the email is sent from a protected preview.
const website = `https://${brand.website}`;
const logo = `${website}/images/logo.png`;

export function escapeHtml(value: string | number) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}
const multiline = (value: string) => escapeHtml(value).replace(/\r\n|\r|\n/g, "<br>");
const paragraph = (value: string) => `<p style="margin:0 0 16px;line-height:1.6;overflow-wrap:anywhere;">${multiline(value)}</p>`;
const trackingHtml = (url?: string) => url ? `<p style="margin:24px 0 0;"><a href="${escapeHtml(url)}" style="color:${color.lavender};font-weight:bold;">Ver estado de mi pedido</a></p><p style="font-size:12px;color:${color.muted};">Enlace personal: no lo compartas. Si compraste con tu cuenta, inicia sesión.</p>` : "";
const trackingText = (url?: string) => url ? `\n\nVer estado de mi pedido (enlace personal, no compartir): ${url}` : "";
const itemText = (order: EmailOrder, dash = "—") => order.items.map(line => `${line.quantity} × ${line.name} ${dash} ${clp(line.unitPrice)} c/u = ${clp(line.quantity * line.unitPrice)}`);

const deliveryRow = (order: EmailOrder) => isShipping(order) ? ["Envío por pagar (no incluido)", shippingTotalLabel] : ["Retiro en tienda", "$0"];

function summary(order: EmailOrder, totalLabel: string, showItems = true, showDelivery = true) {
  const [delivery, deliveryCost] = deliveryRow(order);
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${color.border};border-radius:10px;background-color:${color.surface};color:${color.text};font-size:14px;">
    <tr><td colspan="2" style="padding:16px 16px 12px;color:${color.lavender};font-weight:bold;">Detalle del pedido<br><span style="font-size:12px;font-weight:normal;word-break:break-all;color:${color.muted};">${escapeHtml(order.id)}</span></td></tr>
    ${showItems ? `<tr><th align="left" style="padding:8px 16px;border-bottom:1px solid ${color.border};color:${color.muted};font-size:12px;">Producto</th><th align="right" style="padding:8px 16px;border-bottom:1px solid ${color.border};color:${color.muted};font-size:12px;">Subtotal</th></tr>
    ${order.items.map(item => `<tr><td style="padding:12px 16px;border-bottom:1px solid ${color.border};line-height:1.5;overflow-wrap:anywhere;">${escapeHtml(item.quantity)} × ${escapeHtml(item.name)}<br><span style="color:${color.muted};font-size:12px;">${escapeHtml(clp(item.unitPrice))} c/u</span></td><td align="right" style="padding:12px 16px;border-bottom:1px solid ${color.border};white-space:nowrap;">${escapeHtml(clp(item.quantity * item.unitPrice))}</td></tr>`).join("")}` : ""}
    ${showDelivery ? `<tr><td style="padding:12px 16px;color:${color.muted};">${delivery}</td><td align="right" style="padding:12px 16px;color:${color.muted};">${deliveryCost}</td></tr>` : ""}
    <tr><td style="padding:16px;font-weight:bold;border-top:1px solid ${color.border};">${escapeHtml(totalLabel)}</td><td align="right" style="padding:16px;color:${color.gold};font-size:20px;font-weight:bold;white-space:nowrap;border-top:1px solid ${color.border};">${escapeHtml(clp(order.total_clp))}</td></tr>
  </table>`;
}

export function layout(title: string, status: string, accent: string, intro: string[], content: string, details: string, paymentUrl?: string) {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapeHtml(title)} | ${brand.name}</title>
<style>@import url('https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@400;500;600;700&display=swap'); @media only screen and (max-width:480px){.email-padding{padding:24px 16px!important;}.email-heading{font-size:24px!important;}}</style></head>
<body style="margin:0;padding:0;background-color:${color.background};color:${color.text};font-family:${bodyFont};font-size:15px;line-height:1.6;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${color.background}" style="background-color:${color.background};"><tr><td align="center" style="padding:24px 10px;">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${color.card}" style="width:100%;max-width:600px;background-color:${color.card};border:1px solid ${color.border};border-radius:16px;color:${color.text};font-family:${bodyFont};">
<tr><td align="center" bgcolor="${color.ink}" style="padding:26px 20px 22px;background:${color.ink};border-bottom:3px solid ${color.gold};border-radius:16px 16px 0 0;">
<a href="${website}" style="color:${color.text};text-decoration:none;"><img src="${logo}" width="138" height="124" alt="${brand.name}" style="display:block;border:0;width:138px;height:auto;margin:0 auto 10px;color:${color.text};"><span style="font-size:15px;font-weight:bold;font-family:${displayFont};">${brand.name}</span></a>
</td></tr>
<tr><td class="email-padding" style="padding:30px 28px;">
<span style="display:inline-block;color:${accent};border:1px solid ${accent};border-radius:20px;padding:4px 12px;font-size:12px;font-weight:bold;">${escapeHtml(status)}</span>
<h1 class="email-heading" style="margin:14px 0 20px;color:${color.text};font-family:${displayFont};font-size:28px;line-height:1.2;font-weight:800;">${escapeHtml(title)}</h1>
${intro.map(paragraph).join("")}${content}
${details ? `<div style="margin-top:24px;">${details}</div>` : ""}
${paymentUrl ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:22px;"><tr><td align="center" bgcolor="${color.yellow}" style="border-radius:10px;background-color:${color.yellow};"><a href="${escapeHtml(paymentUrl)}" style="display:block;padding:15px 22px;border:1px solid ${color.yellow};border-radius:10px;color:${color.ink};font-weight:bold;text-decoration:none;font-size:16px;">Pagar con Mercado Pago</a></td></tr></table><p style="margin:12px 0 0;color:${color.muted};font-size:12px;line-height:1.6;word-break:break-all;">Si el botón no funciona, utiliza este enlace:<br><a href="${escapeHtml(paymentUrl)}" style="color:${color.lavender};">${escapeHtml(paymentUrl)}</a></p>` : ""}
</td></tr>
<tr><td align="center" bgcolor="${color.ink}" style="padding:24px 18px;border-top:1px solid ${color.border};background-color:${color.ink};border-radius:0 0 16px 16px;color:${color.muted};font-size:12px;line-height:1.7;">
<strong style="color:${color.text};">${brand.name}</strong><br>${escapeHtml(brand.address)}<br>¿Tienes dudas? <a href="mailto:${brand.email}" style="color:${color.lavender};overflow-wrap:anywhere;">${brand.email}</a><br><a href="${website}" style="color:${color.gold};">${brand.website}</a>
</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}

/** Content is shared between the plain-text fallback and HTML. No provider side effects. */
export function orderEmail(kind: EmailKind, order: EmailOrder, url?: string, tracking?: string) {
  const greeting = `Hola, ${order.customer_name}.`;
  const contact = `Consultas: ${brand.email}`;
  const reference = `Pedido: ${order.id}`;
  let subject: string, title: string, status: string, accent: string, intro: string;
  let details: string[] = [], paymentUrl: string | undefined;
  if (kind === "receipt") {
    subject = `Confirmación de compra · Posada del Hechicero · Pedido ${orderNumber(order.id)}`;
    const buyer = [`Cliente: ${order.customer_name}`, `Correo: ${order.customer_email}`, `Teléfono: ${order.customer_phone}`, `Fecha de aceptación: ${order.accepted_at}`, `Pago confirmado: ${order.paid_at ?? "pendiente"}`];
    const seller = [brand.name + " · " + brand.legalName + " · RUT " + brand.rut, brand.address, brand.email + " · " + brand.phone];
    const fulfillment = [order.pickup_details, ...(isShipping(order) ? [] : [brand.address + " · " + brand.hours]), "Medio de pago: Mercado Pago"];
    const terms = `Condiciones aceptadas: ${order.terms_version}`;
    const text = [...seller, "Confirmación de pedido " + order.id, ...buyer, ...itemText(order), isShipping(order) ? deliveryRow(order).join(": ") : "Retiro: $0", "Total (impuestos incluidos): " + clp(order.total_clp), ...fulfillment, terms, order.terms_snapshot].join("\n\n");
    const receiptDetails = `<h2 style="font-size:16px;color:${color.gold};margin:0 0 12px;">Datos de la compra</h2>${[...buyer, ...fulfillment, ...seller].map(paragraph).join("")}<h2 style="font-size:16px;color:${color.gold};margin:24px 0 12px;">${escapeHtml(terms)}</h2><div style="font-size:13px;line-height:1.7;color:${color.muted};overflow-wrap:anywhere;">${multiline(order.terms_snapshot)}</div>`;
    return { subject, text: text + trackingText(tracking), html: layout("¡Compra confirmada!", "Pago confirmado", color.success, [greeting, "Hemos recibido la confirmación de tu pago. Aquí tienes el detalle y las condiciones de tu compra."], summary(order, "Total (impuestos incluidos)"), receiptDetails + trackingHtml(tracking)) };
  }
  switch (kind) {
    case "request":
      subject = `Recibimos tu pedido · Pedido ${orderNumber(order.id)} · Posada del Hechicero`; title = "¡Recibimos tu pedido!"; status = "Pendiente de aprobación"; accent = color.gold;
      intro = "Recibimos tu pedido. Está pendiente de aprobación: la tienda revisará el stock y los precios. Todavía no hay reserva ni cobro. Te avisaremos por correo cuando se tome una decisión.";
      break;
    case "approval_pending":
      subject = `Pedido ${orderNumber(order.id)} aprobado · Enlace de pago pendiente`; title = "Tu pedido fue aprobado"; status = "Enlace de pago pendiente"; accent = color.lavender;
      intro = "La tienda aprobó tu pedido y reservó los productos. Estamos preparando el enlace de pago. Te lo enviaremos por correo cuando esté disponible; todavía no necesitas pagar.";
      break;
    case "approved": {
      const safeUrl = checkoutUrl(url);
      if (!safeUrl) throw new Error("Enlace de pago inválido para el correo de aprobación.");
      paymentUrl = safeUrl;
      subject = `Tu pedido ${orderNumber(order.id)} está aprobado · Paga ${clp(order.total_clp)}`; title = "¡Tu pedido está aprobado!"; status = "Listo para pagar"; accent = color.success;
      intro = "La tienda ha confirmado disponibilidad, precio y cantidades de tu pedido. Reservamos las unidades y ya puedes realizar el pago.";
      details = [order.pickup_details, ...(isShipping(order) ? [] : [brand.address]), "El enlace tiene una vigencia de 24 horas desde su creación. Si vence, contacta a la tienda antes de volver a comprar."];
      break;
    }
    case "declined":
      subject = `Tu pedido no pudo ser aprobado · Pedido ${orderNumber(order.id)} · Posada del Hechicero`; title = "No pudimos aprobar tu pedido"; status = "Pedido rechazado"; accent = color.alert;
      intro = "No pudimos aprobar tu pedido. No se ha realizado ningún cargo.";
      details = [`Motivo: ${order.decision_note ?? "Disponibilidad no confirmada."}`];
      break;
    case "cancelled":
      subject = `Tu pedido fue cancelado · Pedido ${orderNumber(order.id)} · Posada del Hechicero`; title = "Tu pedido fue cancelado"; status = "Pedido cancelado"; accent = color.alert;
      intro = "La tienda canceló tu pedido tras verificar que no se encontró una orden de pago. No realices ningún pago. Si observas un cargo, contáctanos para revisarlo.";
      details = [`Motivo: ${order.decision_note}`];
      break;
  }
  const cancelled = kind === "cancelled";
  const textDetails = paymentUrl ? [...details.slice(0,-1), "Paga en Mercado Pago usando este enlace:", paymentUrl, details.at(-1)!] : details;
  const text = [greeting, intro, reference, ...(cancelled ? [...details, `Total: ${clp(order.total_clp)}`] : [...itemText(order, kind === "request" || kind === "approval_pending" ? "-" : "—"), deliveryRow(order).join(": "), `Total con impuestos: ${clp(order.total_clp)}`, ...textDetails]), contact].join("\n\n");
  return { subject, text: text + trackingText(tracking), html: layout(title, status, accent, [greeting, intro], summary(order, cancelled ? "Total" : "Total con impuestos", !cancelled, !cancelled), details.map(paragraph).join("") + trackingHtml(tracking), paymentUrl) };
}

export type LifecycleNotice = "cancel-request" | "cancel-admin" | "cancel-denied" | "cancel-confirmed" | "refund-started" | "refund-confirmed";

export function lifecycleEmail(kind: LifecycleNotice, order: EmailOrder, reason?: string | null, tracking?: string) {
  const content: Record<LifecycleNotice, { title: string; status: string; intro: string; accent: string }> = {
    "cancel-request": { title: "Recibimos tu solicitud de cancelación", status: "Solicitud recibida", intro: "Recibimos tu solicitud. La tienda revisará el estado del pedido y del pago. No intentes realizar otro pago ni retirar el pedido hasta recibir una respuesta.", accent: color.gold },
    "cancel-admin": { title: "Nueva solicitud de cancelación", status: "Requiere revisión", intro: "Un cliente solicitó cancelar su pedido. Revisa Pedidos online en el panel de administración para verificar el pago y resolver la solicitud.", accent: color.gold },
    "cancel-denied": { title: "Respuesta a tu solicitud de cancelación", status: "Solicitud rechazada", intro: "La tienda revisó tu solicitud y no pudo autorizarla. El pedido conserva su estado de pago. Si tienes dudas, contáctanos.", accent: color.alert },
    "cancel-confirmed": { title: "Tu pedido fue cancelado", status: "Cancelación confirmada", intro: "Tu pedido fue cancelado sin un cobro acreditado. No realices ningún pago. Si observas un cargo, contáctanos para revisarlo.", accent: color.alert },
    "refund-started": { title: "Tu reembolso está en gestión", status: "Reembolso en revisión", intro: "La tienda autorizó la gestión del reembolso total. Estamos verificando el resultado en Mercado Pago; todavía no podemos confirmar que el dinero haya sido devuelto.", accent: color.gold },
    "refund-confirmed": { title: "Tu reembolso fue confirmado", status: "Reembolso total confirmado", intro: "Mercado Pago confirmó el reembolso total de tu compra. La disponibilidad del dinero depende del medio de pago y de tu entidad emisora.", accent: color.success },
  };
  const {title,status,intro,accent} = content[kind];
  const greeting = kind === "cancel-admin" ? `Cliente: ${order.customer_name}` : `Hola, ${order.customer_name}.`;
  const label = kind === "refund-confirmed" ? "Monto reembolsado" : "Total del pedido";
  const details = reason ? [`Motivo: ${reason}`] : [];
  return { subject: `${title} · Pedido ${orderNumber(order.id)} · ${brand.name}`, text: [greeting,intro,`Pedido: ${order.id}`,`${label}: ${clp(order.total_clp)}`,...details,`Consultas: ${brand.email}`].join("\n\n") + trackingText(kind === "cancel-admin" ? undefined : tracking),
    html: layout(title,status,accent,[greeting,intro],summary(order,label,false,false),details.map(paragraph).join("") + trackingHtml(kind === "cancel-admin" ? undefined : tracking)) };
}
