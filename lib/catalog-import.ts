import { z } from "zod";
import { boardGameAvailabilityLabels, productCatalogKeys, productCatalogs, stockAvailability, type ProductCatalogKey } from "./board-games";

export const MAX_IMPORT_ROWS = 500;
export const importHeaders = ["nombre", "descripcion", "precio_clp", "stock", "estado", "catalogo", "jugadores", "duracion", "edad_recomendada"];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, "_");
}

// RFC 4180-style quoted values, including commas, quotes and newlines. Excel
// in Chile often exports semicolon-delimited CSV instead of comma-delimited.
export function parseCsv(text: string): string[][] {
  let source = text.replace(/^\uFEFF/, "");
  const directive = /^sep=([,;\t])\r?\n/i.exec(source);
  if (directive) source = source.slice(directive[0].length);
  const first = source.split(/\r?\n/, 1)[0];
  const delimiter = directive?.[1] ?? ([";", ",", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0]);
  const rows: string[][] = [];
  let row: string[] = [], value = "", quoted = false, closedQuote = false;
  function pushCell() { row.push(value); value = ""; closedQuote = false; }
  function pushRow() {
    pushCell(); rows.push(row); row = [];
    if (rows.length > MAX_IMPORT_ROWS + 1) throw new Error(`El archivo admite hasta ${MAX_IMPORT_ROWS} productos.`);
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closedQuote = true; }
      } else value += char;
    } else if (char === delimiter) pushCell();
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      pushRow();
    } else if (char === '"' && value === "" && !closedQuote) quoted = true;
    else if (closedQuote || char === '"') throw new Error("Hay comillas incorrectas en el CSV. Revisa el formato del archivo.");
    else value += char;
  }
  if (quoted) throw new Error("Hay un campo entre comillas sin cerrar en el CSV.");
  if (value !== "" || row.length || closedQuote) pushRow();
  return rows;
}

const optionalNumber = (max: number) => z.union([
  z.literal("").transform(() => null),
  z.string().regex(/^\d+$/, "Debe ser un número entero sin símbolos ni separadores.").transform(Number).pipe(z.number().int().min(0).max(max)),
]);
const availabilityKeys = Object.keys(boardGameAvailabilityLabels) as (keyof typeof boardGameAvailabilityLabels)[];
const rowSchema = z.object({
  name: z.string().min(1, "Nombre obligatorio.").max(160),
  description: z.string().min(1, "Descripción obligatoria.").max(600),
  price_clp: optionalNumber(2147483647),
  stock: optionalNumber(2147483647),
  availability: z.enum(availabilityKeys),
  catalog: z.enum(productCatalogKeys),
  players: z.string().max(40),
  duration: z.string().max(40),
  recommended_age: optionalNumber(99),
}).superRefine((row, ctx) => {
  if (row.catalog !== "juegos-de-mesa") return;
  if (!row.players) ctx.addIssue({ code: "custom", path: ["players"], message: "Indica los jugadores." });
  if (!row.duration) ctx.addIssue({ code: "custom", path: ["duration"], message: "Indica la duración." });
  if (row.recommended_age === null) ctx.addIssue({ code: "custom", path: ["recommended_age"], message: "Indica la edad recomendada." });
});

export type ImportProduct = Omit<z.infer<typeof rowSchema>, "catalog" | "players" | "duration"> & { catalog: ProductCatalogKey; players: string | null; duration: string | null; row: number };
export type ImportPreview = { products: ImportProduct[]; errors: string[] };
const rowsSchema = z.array(z.array(z.string().max(4000)).max(30)).min(2).max(MAX_IMPORT_ROWS + 1);
const aliases: Record<string, string> = { name: "nombre", description: "descripcion", price: "precio_clp", precio: "precio_clp", availability: "estado", disponibilidad: "estado", catalog: "catalogo", players: "jugadores", duration: "duracion", recommended_age: "edad_recomendada", edad: "edad_recomendada" };
const catalogAliases = Object.fromEntries(productCatalogKeys.flatMap(key => [[normalize(key), key], [normalize(productCatalogs[key].title), key]]));
const availabilityAliases = Object.fromEntries(availabilityKeys.flatMap(key => [[normalize(key), key], [normalize(boardGameAvailabilityLabels[key]), key]]));

export function validateCatalogImport(input: unknown, defaultCatalog: ProductCatalogKey): ImportPreview {
  const result = rowsSchema.safeParse(input);
  if (!result.success) return { products: [], errors: [`El archivo debe contener entre 1 y ${MAX_IMPORT_ROWS} productos, con un máximo de 30 columnas y 4000 caracteres por celda.`] };
  const [header, ...rows] = result.data;
  const names = header.map(value => aliases[normalize(value)] ?? normalize(value));
  const present = names.filter(Boolean);
  if (!names.includes("nombre") || !names.includes("descripcion")) return { products: [], errors: ["La primera fila debe contener las columnas nombre y descripcion. Descarga la plantilla."] };
  if (new Set(present).size !== present.length) return { products: [], errors: ["Hay encabezados duplicados en el archivo."] };
  const products: ImportProduct[] = [], errors: string[] = [];
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    if (!row.some(value => value.trim())) continue;
    const number = index + 2;
    if (row.slice(names.length).some(value => value.trim())) {
      errors.push(`Fila ${number}: contiene datos sin encabezado. Revisa los separadores o las columnas.`);
      continue;
    }
    const cells = Object.fromEntries(names.map((name, i) => [name, (row[i] ?? "").trim()]));
    const parsed = rowSchema.safeParse({
      name: cells.nombre, description: cells.descripcion, price_clp: cells.precio_clp ?? "", stock: cells.stock ?? "",
      availability: cells.estado ? availabilityAliases[normalize(cells.estado)] : "disponible",
      catalog: cells.catalogo ? catalogAliases[normalize(cells.catalogo)] : defaultCatalog,
      players: cells.jugadores ?? "", duration: cells.duracion ?? "", recommended_age: cells.edad_recomendada ?? "",
    });
    if (!parsed.success) {
      errors.push(`Fila ${number}: ${parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`);
      continue;
    }
    const data = parsed.data;
    const key = JSON.stringify(data);
    if (seen.has(key)) { errors.push(`Fila ${number}: producto idéntico a otra fila del archivo.`); continue; }
    seen.add(key);
    products.push({ ...data, row: number, players: data.players || null, duration: data.duration || null,
      stock: data.stock ?? (data.availability === "agotado" ? 0 : null),
      availability: stockAvailability(data.availability, data.stock) });
  }
  if (!products.length && !errors.length) errors.push("El archivo no contiene productos.");
  return { products, errors };
}
