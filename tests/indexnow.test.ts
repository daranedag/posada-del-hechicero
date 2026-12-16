import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { indexNowKey, indexNowPayload } from "../lib/indexnow";

test("el archivo de clave de IndexNow está en la raíz del sitio con la misma clave", () => {
  assert.match(indexNowKey, /^[a-zA-Z0-9-]{8,128}$/);
  const file = `public/${indexNowKey}.txt`;
  assert.ok(existsSync(file));
  assert.equal(readFileSync(file, "utf8").trim(), indexNowKey);
});

test("arma la solicitud con URLs absolutas, sin duplicados ni otros dominios", () => {
  const payload = indexNowPayload(["/magic", "/magic", "/producto/x", "https://otro.cl/a"], "https://www.posadadelhechicero.cl");
  assert.equal(payload.host, "www.posadadelhechicero.cl");
  assert.equal(payload.keyLocation, `https://www.posadadelhechicero.cl/${indexNowKey}.txt`);
  assert.deepEqual(payload.urlList, ["https://www.posadadelhechicero.cl/magic", "https://www.posadadelhechicero.cl/producto/x"]);
});
