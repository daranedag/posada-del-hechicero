/** Code 128: un solo formato para cualquier código que lee la caja (EAN, UPC o interno). */
const widths = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 "
  + "212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 "
  + "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 "
  + "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112").split(" ");
const startB = 104, startC = 105, toC = 99, stop = 106;

function symbols(text: string) {
  const pairs = (digits: string) => digits.match(/\d\d/g)!.map(Number);
  // Los códigos numéricos van de a dos dígitos: barras más anchas, que se leen mejor en etiquetas chicas.
  if (/^\d{4,}$/.test(text)) return text.length % 2 ? [startB, text.charCodeAt(0) - 32, toC, ...pairs(text.slice(1))] : [startC, ...pairs(text)];
  return [startB, ...[...text].map(char => char.charCodeAt(0) - 32)];
}

/** Barras negras como [posición, ancho] en módulos, y el ancho total sin márgenes. */
export function code128(text: string): { bars: [number, number][]; width: number } {
  if (!/^[\x20-\x7e]{1,64}$/.test(text)) throw new Error("Código inválido");
  const values = symbols(text);
  const check = values.reduce((sum, value, index) => sum + value * Math.max(index, 1), 0) % 103;
  const bars: [number, number][] = [];
  let x = 0;
  for (const value of [...values, check, stop]) [...widths[value]].forEach((digit, index) => { if (index % 2 === 0) bars.push([x, Number(digit)]); x += Number(digit); });
  return { bars, width: x };
}

/** SVG que llena su caja, con el margen blanco de 10 módulos que exige el lector. */
export function code128Svg(text: string) {
  const { bars, width } = code128(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 0 ${width + 20} 1" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${bars.map(([x, w]) => `M${x} 0h${w}v1h-${w}z`).join("")}"/></svg>`;
}
