import { test } from "node:test";
import assert from "node:assert/strict";
import { hann, applyWindow } from "./windows.js";
import { amplitudeSpectrum } from "./fft.js";

const TOL = 1e-12;

test("W1: hann(5)", () => {
  const w = hann(5);
  const expected = [0, 0.5, 1, 0.5, 0];
  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(w[i] - expected[i]) < TOL, `w[${i}]: ${w[i]} vs ${expected[i]}`);
  }
});

test("W2: casos borde", () => {
  assert.equal(hann(0).length, 0);
  const w1 = hann(1);
  assert.equal(w1.length, 1);
  assert.ok(Math.abs(w1[0] - 1) < TOL);
  assert.throws(() => hann(-1), RangeError);
  assert.throws(() => hann(2.5), RangeError);
});

test("W3: applyWindow", () => {
  const signal = [2, 2, 2, 2, 2];
  const w = hann(5);
  const out = applyWindow(signal, w);
  const expected = [0, 1, 2, 1, 0];
  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(out[i] - expected[i]) < TOL, `out[${i}]: ${out[i]} vs ${expected[i]}`);
  }
  assert.deepEqual(Array.from(signal), [2, 2, 2, 2, 2]);
  assert.throws(() => applyWindow([1, 2, 3], hann(5)), Error);
});

test("W4: menos fuga espectral con Hann (F2-2)", () => {
  const fs = 360;
  const n = 1024;
  const signal = Array.from(
    { length: n },
    (_, i) => Math.sin((2 * Math.PI * 60.5 * i) / fs),
  );

  const rect = amplitudeSpectrum(signal, fs);
  const hannSpec = amplitudeSpectrum(signal, fs, { window: "hann" });

  function leakageSum({ freqs, amps }) {
    let peak = 0;
    for (let k = 1; k < amps.length; k++) if (amps[k] > amps[peak]) peak = k;
    let sum = 0;
    for (let k = 0; k < amps.length; k++) {
      if (Math.abs(freqs[k] - freqs[peak]) > 5) sum += amps[k];
    }
    return sum;
  }

  const sumRect = leakageSum(rect);
  const sumHann = leakageSum(hannSpec);
  console.log(`W4 fuga rect=${sumRect}, hann=${sumHann}, cociente=${sumRect / sumHann}`);

  assert.ok(sumRect >= 10 * sumHann, `sumRect=${sumRect}, sumHann=${sumHann}`);
});

test("W5: escala con Hann", () => {
  const fs = 360;
  const n = 1024;
  const signal = Array.from(
    { length: n },
    (_, i) => Math.sin((2 * Math.PI * 45 * i) / fs),
  );
  const { freqs, amps } = amplitudeSpectrum(signal, fs, { window: "hann" });
  let peak = 0;
  for (let k = 1; k < amps.length; k++) if (amps[k] > amps[peak]) peak = k;
  assert.ok(Math.abs(freqs[peak] - 45) < 0.5, `pico en ${freqs[peak]} Hz`);
  assert.ok(Math.abs(amps[peak] - 1) < 0.01, `amplitud ${amps[peak]}`);
});

test("W6: opcion invalida y 'none' equivalente a sin opciones", () => {
  const fs = 360;
  const n = 720;
  const signal = Array.from(
    { length: n },
    (_, i) => Math.sin((2 * Math.PI * 60 * i) / fs),
  );
  assert.throws(() => amplitudeSpectrum(signal, fs, { window: "foo" }), Error);

  const a = amplitudeSpectrum(signal, fs);
  const b = amplitudeSpectrum(signal, fs, { window: "none" });
  assert.equal(a.amps.length, b.amps.length);
  for (let k = 0; k < a.amps.length; k++) {
    assert.equal(a.amps[k], b.amps[k]);
  }
});
