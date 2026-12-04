import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { brand, brandCopy, initialTheme } from "../lib/brand";

const css = readFileSync("app/globals.css", "utf8");
const colors = /--([\w-]+): ([\d.]+) ([\d.]+)% ([\d.]+)%; \/\* (#[\dA-F]{6}) \*\//g;
function luminance(hex: string) {
  return hex.slice(1).match(/../g)!.map((part, i) => {
    const c = parseInt(part, 16) / 255;
    return (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
  }).reduce((sum, value) => sum + value, 0);
}

function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}

function hslToHex(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return ("#" + f(0) + f(8) + f(4)).toUpperCase();
}

test("los tokens publicados convierten exactamente a los colores del manual", () => {
  const matches = [...css.matchAll(colors)];
  assert.equal(matches.length, 34);
  for (const [, token, h, s, l, hex] of matches) {
    assert.equal(hslToHex(Number(h), Number(s), Number(l)), hex, token);
  }
  const dark = matches.slice(0, 17).map(m => [m[1], m[5]]);
  const light = matches.slice(17).map(m => [m[1], m[5]]);
  assert.equal(Object.fromEntries(dark).fondo, "#0F0A24");
  assert.equal(Object.fromEntries(light).fondo, "#FBF8FD");
  assert.equal(Object.fromEntries(dark).primario, "#7A4BAF");
  assert.equal(Object.fromEntries(light).primario, "#5F397E");
  for (const entries of [dark, light]) {
    const t = Object.fromEntries(entries);
    for (const surface of ["fondo", "superficie", "superficie-2"]) {
      for (const text of ["texto", "texto-suave", "enlace", "exito", "alerta"]) {
        assert.ok(contrast(t[text], t[surface]) >= 4.5, text + " / " + surface);
      }
      assert.ok(contrast(t["borde-fuerte"], t[surface]) >= 3);
    }
    assert.ok(contrast(t["sobre-primario"], t.primario) >= 4.5);
    assert.ok(contrast(t["sobre-primario"], t["primario-hover"]) >= 4.5);
    assert.ok(contrast(t["sobre-acento"], t.acento) >= 4.5);
  }
});

test("el tema oscuro es predeterminado y se respeta el tema claro explícito", () => {
  assert.equal(initialTheme(null), "dark");
  assert.equal(initialTheme("dark"), "dark");
  assert.equal(initialTheme("light"), "light");
  assert.equal(initialTheme("invalid"), "dark");
});

test("los datos de contacto son los oficiales y no se anuncia una ubicación incorrecta", () => {
  assert.equal(brand.address, "Aníbal Pinto 1843, Local 3, Valdivia");
  assert.equal(brand.hours, "Lunes a viernes 14:30 a 22:00 · Sábado 12:00 a 20:00 · Domingo cerrado");
  assert.equal(brand.email, "posada.delhechicero@gmail.com");
  assert.equal(brandCopy("Estamos en pleno centro de Valdivia."), "Estamos en Valdivia.");
  assert.equal(brandCopy("Juegos en el corazón de Valdivia."), "Juegos en Valdivia.");
  assert.equal(brandCopy("Ven a jugar cada martes."), "Ven a jugar cada martes.");
});

