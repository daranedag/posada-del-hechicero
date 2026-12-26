import { cartKey, type CartItem, type Quote } from "./shop";

/** Presentation only. Never pass estimated totals into the checkout confirmation. */
export function cartEstimate(items: CartItem[], quote?: Quote | null) {
  const rows = items.map(item => ({
    item,
    line: quote?.lines.find(line => cartKey(line) === cartKey(item)),
    product: quote?.products?.find(product => cartKey(product) === cartKey(item)),
  }));
  const complete = rows.every(row => !!row.line);
  return { rows, complete, total: rows.reduce((sum, row) => sum + (row.line?.unitPrice ?? 0) * row.item.quantity, 0) };
}
