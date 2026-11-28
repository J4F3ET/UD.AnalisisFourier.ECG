import test from "node:test";
import assert from "node:assert/strict";
import { transformSamples, inverseBandLimited, sampleFunction, analytic } from "./fourierTransform.js";

// Interpolacion lineal entre bins del resultado de transformSamples.
function interp(res, w) {
  const h = res.omega[1] - res.omega[0];
  const x = w / h;
  const k = Math.floor(x);
  const a = x - k;
  const re = res.re[k] * (1 - a) + res.re[k + 1] * a;
  const im = res.im[k] * (1 - a) + res.im[k + 1] * a;
  return { re, im, mag: Math.hypot(re, im) };
}

test("e^{-5t}u(t): |F| numerico coincide con los valores de clase y con la formula", () => {
  const dt = 1e-3;
  const fn = analytic.expDecay(5);
  const s = sampleFunction(fn.f, 0, 8, dt);
  s.f[0] = 0.5; // valor promedio en el salto (teorema de convergencia)
  const res = transformSamples(s.f, dt, { t0: 0, padTo: 1 << 20 });

  const cases = [
    [0, 0.2],
    [0.959, 0.19642],
    [4.794, 0.14437],
  ];
  for (const [w, expected] of cases) {
    const got = interp(res, w).mag;
    assert.ok(Math.abs(got - expected) < 1e-3, `|F(${w})|=${got} vs clase ${expected}`);
    assert.ok(Math.abs(got - fn.F(w).mag) < 1e-3, `|F(${w})|=${got} vs analitica ${fn.F(w).mag}`);
  }
});

test("pulso |t|<=2: |F(0)| ~ 4, |F(1)| ~ 3.637 y fase corregida ~ 0 (pulso par)", () => {
  const dt = 1e-3;
  const T = 2;
  const fn = analytic.pulse(T);
  const s = sampleFunction(fn.f, -4, 4, dt);
  const res = transformSamples(s.f, dt, { t0: -4, padTo: 1 << 20 });

  const f0 = interp(res, 0);
  assert.ok(Math.abs(f0.mag - 4) < 2e-2, `|F(0)|=${f0.mag}`);

  const f1 = interp(res, 1);
  // F(w) = 2 sen(wT)/w con T = 2: F(1) = 2 sen(2) ~ 1.8186 (la cifra 3.637 de clase no cuadra con la formula)
  assert.ok(Math.abs(f1.mag - Math.abs((2 * Math.sin(2)) / 1)) < 2e-2, `|F(1)|=${f1.mag}`);
  assert.ok(Math.abs(f1.im) < 2e-2, `parte imaginaria en w=1: ${f1.im}`);
  assert.ok(Math.abs(f1.mag - fn.F(1).mag) < 2e-2);
});

test("inverseBandLimited con Infinity devuelve la senal original", () => {
  const dt = 0.01;
  const f = Float64Array.from({ length: 300 }, (_, n) => Math.sin(n * dt * 3) + 0.4 * Math.cos(n * dt * 17));
  const y = inverseBandLimited(f, dt, Infinity);
  assert.equal(y.length, f.length);
  let err = 0;
  for (let n = 0; n < f.length; n++) err = Math.max(err, Math.abs(y[n] - f[n]));
  assert.ok(err < 1e-9, `error ${err}`);
});

test("inverseBandLimited con omegaMax pequeno suaviza la senal", () => {
  const dt = 0.01;
  const N = 512;
  const f = Float64Array.from({ length: N }, (_, n) => Math.sin(2 * Math.PI * 0.5 * n * dt) + 0.5 * Math.sin(2 * Math.PI * 5 * n * dt));
  const y = inverseBandLimited(f, dt, 2 * Math.PI * 1);
  assert.equal(y.length, N);
  let diff = 0;
  let ey = 0;
  let ef = 0;
  for (let n = 0; n < N; n++) {
    diff += (y[n] - f[n]) ** 2;
    ey += y[n] ** 2;
    ef += f[n] ** 2;
  }
  assert.ok(diff > 0);
  assert.ok(ey < ef);
});

test("sampleFunction muestrea en [t0, t1) con paso dt", () => {
  const s = sampleFunction((t) => 2 * t, 0, 1, 0.25);
  assert.equal(s.f.length, 4);
  assert.deepEqual(Array.from(s.t), [0, 0.25, 0.5, 0.75]);
  assert.deepEqual(Array.from(s.f), [0, 0.5, 1, 1.5]);
});
