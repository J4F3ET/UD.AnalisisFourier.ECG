import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spectralFilter, notch, highpass, lowpass, combine, snrDb } from "./filters.js";
import { amplitudeSpectrum } from "./fft.js";

const FS = 360;

function loadSamples(name) {
  const data = JSON.parse(
    readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf-8"),
  );
  return data.samples;
}

const ecg100 = loadSamples("100.json");

function bandMax(x, lo, hi) {
  const { freqs, amps } = amplitudeSpectrum(x, FS, { window: "hann" });
  let m = -Infinity;
  for (let k = 0; k < freqs.length; k++) {
    if (freqs[k] >= lo && freqs[k] <= hi) m = Math.max(m, amps[k]);
  }
  return m;
}

test("U1: identidad con relleno por reflejo", () => {
  function maxError(input) {
    const out = spectralFilter(input, FS, () => 1);
    let maxErr = 0;
    for (let i = 0; i < input.length; i++) {
      maxErr = Math.max(maxErr, Math.abs(out[i] - input[i]));
    }
    return maxErr;
  }

  const ecgCopy = Array.from(ecg100);
  const errEcg = maxError(ecg100);
  console.log(`U1 error identidad ECG 100 (108000): ${errEcg}`);
  assert.ok(errEcg < 1e-9, `error ECG: ${errEcg}`);
  assert.deepEqual(Array.from(ecg100), ecgCopy);

  const randomNoise = Array.from({ length: 1024 }, () => Math.random() * 2 - 1);
  const randomCopy = randomNoise.slice();
  const errRandom = maxError(randomNoise);
  console.log(`U1 error identidad ruido 1024: ${errRandom}`);
  assert.ok(errRandom < 1e-9, `error random: ${errRandom}`);
  assert.deepEqual(randomNoise, randomCopy);

  for (const len of [3, 5, 1]) {
    const x = Array.from({ length: len }, (_, i) => i + 1);
    const xCopy = x.slice();
    const err = maxError(x);
    console.log(`U1 error identidad longitud ${len}: ${err}`);
    assert.ok(err < 1e-9, `error len=${len}: ${err}`);
    assert.deepEqual(x, xCopy);
  }
});

test("U2: valores de las ganancias", () => {
  const TOL = 1e-12;
  const n = notch();
  assert.ok(Math.abs(n(60) - 0) < TOL);
  assert.ok(Math.abs(n(60.5) - 0) < TOL);
  assert.ok(Math.abs(n(60.75) - 0.5) < TOL);
  assert.ok(Math.abs(n(59.25) - 0.5) < TOL);
  assert.ok(Math.abs(n(61) - 1) < TOL);
  assert.ok(Math.abs(n(1.2) - 1) < TOL);

  const hp = highpass();
  assert.ok(Math.abs(hp(0) - 0) < TOL);
  assert.ok(Math.abs(hp(0.5) - 0) < TOL);
  assert.ok(Math.abs(hp(0.65) - 0.5) < TOL);
  assert.ok(Math.abs(hp(0.8) - 1) < TOL);

  const lp = lowpass();
  assert.ok(Math.abs(lp(35) - 1) < TOL);
  assert.ok(Math.abs(lp(37.5) - 0.5) < TOL);
  assert.ok(Math.abs(lp(40) - 0) < TOL);
  assert.ok(Math.abs(lp(100) - 0) < TOL);

  const both = combine(highpass(), lowpass());
  assert.ok(Math.abs(both(20) - 1) < TOL);
  assert.ok(Math.abs(both(0.65) - 0.5) < TOL);

  assert.throws(() => notch(-1), RangeError);
  assert.throws(() => notch(60, -1), RangeError);
  assert.throws(() => notch(60, 0.5, 0), RangeError);
  assert.throws(() => highpass(-1), RangeError);
  assert.throws(() => highpass(0.5, 0), RangeError);
  assert.throws(() => lowpass(-1), RangeError);
  assert.throws(() => lowpass(40, -1), RangeError);
});

test("U3: snrDb", () => {
  const snr = snrDb([1, 1], [1.1, 0.9]);
  assert.ok(Math.abs(snr - 20) < 1e-9, `snr=${snr}`);
  assert.equal(snrDb([1, 2, 3], [1, 2, 3]), Infinity);
  assert.throws(() => snrDb([1, 2], [1, 2, 3]), Error);
});

test("U4: notch sintetico reduce el pico de 60 Hz sin tocar 1.2 Hz (F2-3)", () => {
  const n = 3600;
  const x = Array.from({ length: n }, (_, i) => {
    const t = i / FS;
    return Math.sin(2 * Math.PI * 1.2 * t) + 0.5 * Math.sin(2 * Math.PI * 60 * t);
  });
  const y = spectralFilter(x, FS, notch());

  const before60 = bandMax(x, 59, 61);
  const after60 = bandMax(y, 59, 61);
  const reduction = (1 - after60 / before60) * 100;

  const before12 = bandMax(x, 1.0, 1.4);
  const after12 = bandMax(y, 1.0, 1.4);
  const change12 = (Math.abs(after12 - before12) / before12) * 100;

  console.log(`U4 reduccion pico 60 Hz: ${reduction.toFixed(2)}%, cambio pico 1.2 Hz: ${change12.toFixed(4)}%`);

  assert.ok(reduction > 95, `reduccion insuficiente: ${reduction}%`);
  assert.ok(change12 < 2, `cambio excesivo en 1.2 Hz: ${change12}%`);
});

test("U5: transicion suave, sin artefacto de borde en el interior", () => {
  const n = 3600;
  const x = Array.from({ length: n }, (_, i) => {
    const t = i / FS;
    return Math.sin(2 * Math.PI * 1.2 * t) + 0.5 * Math.sin(2 * Math.PI * 60 * t);
  });
  const y = spectralFilter(x, FS, notch());

  let maxErr = 0;
  for (let i = 360; i < 3240; i++) {
    const t = i / FS;
    const expected = Math.sin(2 * Math.PI * 1.2 * t);
    maxErr = Math.max(maxErr, Math.abs(y[i] - expected));
  }
  console.log(`U5 error interior (muestras 360-3240): ${maxErr}`);
  assert.ok(maxErr < 0.05, `error interior: ${maxErr}`);
});

test("U6: comportamiento en DC", () => {
  const constSignal = new Array(1024).fill(3);
  const yConst = spectralFilter(constSignal, FS, highpass());
  let maxA = 0;
  for (let i = 0; i < yConst.length; i++) maxA = Math.max(maxA, Math.abs(yConst[i]));
  assert.ok(maxA < 1e-9, `(a) max |y|: ${maxA}`);

  const n = 1000;
  const s = Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 5 * i) / FS));
  const withOffset = s.map((v) => v + 3);
  const yOffset = spectralFilter(withOffset, FS, highpass());
  const yPlain = spectralFilter(s, FS, highpass());
  let maxB = 0;
  for (let i = 0; i < n; i++) maxB = Math.max(maxB, Math.abs(yOffset[i] - yPlain[i]));
  assert.ok(maxB < 1e-9, `(b) max error: ${maxB}`);

  const yIdentity = spectralFilter(withOffset, FS, () => 1);
  const meanIn = withOffset.reduce((a, b) => a + b, 0) / withOffset.length;
  const meanOut = Array.from(yIdentity).reduce((a, b) => a + b, 0) / yIdentity.length;
  console.log(`U6 (c) media entrada=${meanIn.toFixed(4)}, media salida=${meanOut.toFixed(4)}`);
  assert.ok(Math.abs(meanIn - meanOut) < 1e-9, `(c) diferencia de medias: ${Math.abs(meanIn - meanOut)}`);
});
