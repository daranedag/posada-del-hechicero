export interface ConsultItem {
  id: string;
  name: string;
  kind: string;
  price: string | null;
}

export const consultCartLimit = 30;

export function parseConsultItems(raw: string | null): ConsultItem[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is ConsultItem =>
      typeof item === "object" && item !== null
      && typeof item.id === "string" && typeof item.name === "string" && typeof item.kind === "string"
      && (item.price === null || typeof item.price === "string"))
      .slice(0, consultCartLimit);
  } catch {
    return [];
  }
}

export function addConsultItem(items: ConsultItem[], item: ConsultItem) {
  return items.some(existing => existing.id === item.id) ? items : [...items, item].slice(-consultCartLimit);
}

export function createConsultCartStorage(load: () => string | null, save: (raw: string) => void) {
  let cachedRaw: string | null | undefined;
  let items: ConsultItem[] = [];
  let memoryOnly = false;

  function read() {
    if (!memoryOnly) {
      try {
        const raw = load();
        if (raw !== cachedRaw) {
          cachedRaw = raw;
          items = parseConsultItems(raw);
        }
      } catch {
        memoryOnly = true;
      }
    }
    return items;
  }

  function update(change: (current: ConsultItem[]) => ConsultItem[]) {
    items = change(read());
    if (!memoryOnly) {
      try {
        const raw = JSON.stringify(items);
        save(raw);
        cachedRaw = raw;
      } catch {
        memoryOnly = true;
      }
    }
  }

  return { read, update };
}

export function consultMessage(items: ConsultItem[]) {
  if (items.length === 0) return "";
  const lines = items.map(item => `• ${item.name} (${item.kind}${item.price ? `, ${item.price}` : ""})`);
  return [`Hola, quisiera consultar disponibilidad de ${items.length === 1 ? "este producto" : "estos productos"}:`, ...lines, "¡Gracias!"].join("\n");
}
