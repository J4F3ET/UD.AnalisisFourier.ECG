import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isolateBeat, pickNormalBeat, beatDuration } from "./beat.js";

const record = JSON.parse(fs.readFileSync(new URL("../public/data/100.json", import.meta.url), "utf8"));

test("aisla un latido: longitud 252, dt = 1/360 y t0 = -0.25 s", () => {
  const i = pickNormalBeat(record);
  const b = isolateBeat(record, i);
  assert.equal(b.f.length, 252);
  assert.equal(b.t.length, 252);
  assert.equal(b.dt, 1 / 360);
  assert.ok(Math.abs(b.t0 + 0.25) < 1e-12);
  assert.ok(b.f instanceof Float64Array && b.t instanceof Float64Array);
});

test("el maximo de |f| cae a menos de 0.03 s de la onda R (t = 0)", () => {
  const b = isolateBeat(record, pickNormalBeat(record));
  let mi = 0;
  for (let n = 1; n < b.f.length; n++) if (Math.abs(b.f[n]) > Math.abs(b.f[mi])) mi = n;
  assert.ok(Math.abs(b.t[mi]) < 0.03);
});

test("los bordes son cero por la rampa coseno", () => {
  const b = isolateBeat(record, pickNormalBeat(record));
  assert.ok(Math.abs(b.f[0]) < 1e-9);
  assert.ok(Math.abs(b.f[b.f.length - 1]) < 1e-9);
});

test("en t = 0 la onda R del registro 100 es positiva y supera 0.5 mV", () => {
  const b = isolateBeat(record, pickNormalBeat(record));
  const n0 = Math.round(0.25 * 360); // muestra con t = 0
  assert.ok(Math.abs(b.t[n0]) < 1e-12);
  assert.ok(b.f[n0] > 0.5);
});

test("pickNormalBeat devuelve un latido con symbol N", () => {
  const i = pickNormalBeat(record);
  assert.ok(Number.isInteger(i) && i >= 2);
  assert.equal(record.beats[i].symbol, "N");
});

test("isolateBeat con indice fuera de rango lanza error", () => {
  assert.throws(() => isolateBeat(record, record.beats.length), Error);
  assert.throws(() => isolateBeat(record, -1), Error);
});

test("isolateBeat lanza error si el corte se sale del registro", () => {
  // El primer latido (muestra 77) no tiene 90 muestras previas.
  assert.throws(() => isolateBeat(record, 0), /se sale del registro/);
});

test("beatDuration suma antes y despues", () => {
  assert.ok(Math.abs(beatDuration({ before: 0.25, after: 0.45 }) - 0.7) < 1e-12);
});
