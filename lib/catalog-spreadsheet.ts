import { MAX_IMPORT_ROWS, parseCsv } from "./catalog-import";

const elements = (root: Document | Element, name: string) => Array.from(root.getElementsByTagNameNS("*", name));
const xml = (value: string) => {
  if (value.length > 8 * 1024 * 1024) throw new Error("La hoja de Excel es demasiado grande.");
  const document = new DOMParser().parseFromString(value, "application/xml");
  if (elements(document, "parsererror").length) throw new Error("El archivo Excel no es válido.");
  return document;
};
const cellText = (root: Element) => elements(root, "t").map(item => item.textContent ?? "").join("");

export async function readCatalogSpreadsheet(file: File, maxRows = MAX_IMPORT_ROWS): Promise<string[][]> {
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error("Elige un archivo de hasta 2 MB.");
  if (/\.csv$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder("utf-8").decode(bytes);
    return parseCsv(text.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : text);
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Usa un archivo .xlsx o .csv (Excel antiguo .xls debe guardarse como .xlsx).");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  async function read(path: string) {
    const entry = zip.file(path);
    if (!entry) throw new Error("No se encontró una hoja válida en el archivo Excel.");
    return xml(await entry.async("string"));
  }
  const workbook = await read("xl/workbook.xml");
  const sheet = elements(workbook, "sheet")[0];
  const relationId = sheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? sheet?.getAttribute("r:id");
  const relationships = await read("xl/_rels/workbook.xml.rels");
  const target = elements(relationships, "Relationship").find(item => item.getAttribute("Id") === relationId)?.getAttribute("Target");
  if (!target || !/^\/?(?:xl\/)?worksheets\/[\w.-]+\.xml$/.test(target)) throw new Error("No se encontró la primera hoja de Excel.");
  const path = target.startsWith("/") ? target.slice(1) : target.startsWith("xl/") ? target : `xl/${target}`;
  const shared = zip.file("xl/sharedStrings.xml") ? elements(await read("xl/sharedStrings.xml"), "si").map(cellText) : [];
  const worksheet = await read(path);
  const rows: string[][] = [];
  for (const row of elements(worksheet, "row")) {
    const values: string[] = [];
    for (const cell of elements(row, "c")) {
      const type = cell.getAttribute("t");
      const raw = elements(cell, "v")[0]?.textContent ?? "";
      if (elements(cell, "f").length) throw new Error("La hoja contiene fórmulas. Copia y pega los valores antes de importar.");
      if (type === "e") throw new Error("La hoja contiene celdas con errores de Excel.");
      const value = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? cellText(cell) : raw;
      if (!value) continue;
      const letters = /^([A-Z]+)\d+$/i.exec(cell.getAttribute("r") ?? "")?.[1]?.toUpperCase();
      const index = letters ? [...letters].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1 : values.length;
      if (index >= 30) throw new Error("La hoja admite hasta 30 columnas con datos.");
      while (values.length <= index) values.push("");
      values[index] = value;
    }
    if (!values.length) continue;
    const number = Number(row.getAttribute("r")) || rows.length + 1;
    if (number > maxRows + 1) throw new Error(`El archivo admite hasta ${maxRows} productos, desde la primera fila de encabezados.`);
    while (rows.length < number - 1) rows.push([]);
    rows.push(values);
  }
  return rows;
}
