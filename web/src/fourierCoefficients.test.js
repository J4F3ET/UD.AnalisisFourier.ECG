import test from "node:test";
import assert from "node:assert/strict";
import { trigCoefficients, reconstruct } from "./fourierCoefficients.js";

test("recupera a0, a_n y b_n de una suma conocida", () => {
  const N = 256;
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / N;
    x[i] = 1.5 + 2 * Math.cos(2 * Math.PI * 3 * t) - 0.7 * Math.sin(2 * Math.PI * 5 * t);
  }
  const c = trigCoefficients(x);
  assert.ok(Math.abs(c.a[0] / 2 - 1.5) < 1e-9);
  assert.ok(Math.abs(c.a[3] - 2) < 1e-9);
  assert.ok(Math.abs(c.b[5] + 0.7) < 1e-9);
  assert.ok(Math.abs(c.a[4]) < 1e-9 && Math.abs(c.b[3]) < 1e-9);
});

test("con todos los armonicos la reconstruccion es la senal; con pocos, solo esos terminos", () => {
  const N = 128;
  const x = Float64Array.from({ length: N }, (_, i) => Math.sin(i * 0.37) + (i % 7) * 0.1);
  const c = trigCoefficients(x);
  const full = reconstruct(c, c.maxHarmonic);
  // El armonico de Nyquist (n = N/2) no se incluye: se suma aparte para comprobar exactitud.
  let nyq = 0;
  for (let i = 0; i < N; i++) nyq += x[i] * (i % 2 === 0 ? 1 : -1);
  nyq /= N;
  let err = 0;
  for (let i = 0; i < N; i++) err = Math.max(err, Math.abs(full[i] + nyq * (i % 2 === 0 ? 1 : -1) - x[i]));
  assert.ok(err < 1e-9);

  const y = Float64Array.from({ length: N }, (_, i) => 1 + Math.cos((2 * Math.PI * 2 * i) / N));
  const cy = trigCoefficients(y);
  const r1 = reconstruct(cy, 1);
  const r2 = reconstruct(cy, 2);
  assert.ok(Math.abs(r1[0] - 1) < 1e-9); // solo a0/2 + n=1 (a_1 = 0)
  assert.ok(Math.abs(r2[0] - y[0]) < 1e-9);
});
