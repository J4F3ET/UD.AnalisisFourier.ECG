import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detectRPeaks, matchBeats, heartRate, heartRateFromSpectrum } from "./heart.js";

const FS = 360;

function loadRecord(name) {
  return JSON.parse(
    readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf-8"),
  );
}

const rec100 = loadRecord("100.json");
const rec208 = loadRecord("208.json");

function lcgNoise(seed, n, amplitude) {
  let s = seed;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    const u = s / 2147483647;
    out[i] = amplitude * (2 * u - 1);
  }
  return out;
}

test("H1: detector en el registro 100 (F2-7)", () => {
  const start = performance.now();
  const peaks = detectRPeaks(rec100.samples, FS);
  const ms = performance.now() - start;
  const annotated = rec100.beats.map((b) => b.sample);
  const { tp, fp, fn, sensitivity, ppv } = matchBeats(peaks, annotated);
  console.log(
    `H1 TP=${tp} FP=${fp} FN=${fn} sensibilidad=${(sensitivity * 100).toFixed(2)}% PPV=${(ppv * 100).toFixed(2)}% tiempo=${ms.toFixed(2)} ms`,
  );
  assert.ok(sensitivity > 0.95, `sensibilidad=${sensitivity}`);
  assert.ok(ppv > 0.95, `ppv=${ppv}`);
});

test("H2: FC por dos metodos en el registro 100 (F2-8)", () => {
  const peaks = detectRPeaks(rec100.samples, FS);
  const hrPeaks = heartRate(peaks, FS);
  const hrSpectrum = heartRateFromSpectrum(rec100.samples, FS);
  console.log(
    `H2 FC por picos=${hrPeaks.toFixed(2)} lpm, FC por espectro=${hrSpectrum.toFixed(2)} lpm`,
  );
  assert.ok(Math.abs(hrPeaks - 74.2) <= 3, `hrPeaks=${hrPeaks}`);
  assert.ok(Math.abs(hrSpectrum - 74.2) <= 3, `hrSpectrum=${hrSpectrum}`);
  assert.ok(Math.abs(hrPeaks - hrSpectrum) <= 3, `diferencia=${Math.abs(hrPeaks - hrSpectrum)}`);
});

test("H3: registro 208 (informativo)", () => {
  const peaks = detectRPeaks(rec208.samples, FS);
  const annotated = rec208.beats.map((b) => b.sample);
  const { tp, fp, fn, sensitivity, ppv } = matchBeats(peaks, annotated);
  const hrPeaks = heartRate(peaks, FS);
  const hrSpectrum = heartRateFromSpectrum(rec208.samples, FS);
  console.log(
    `H3 registro 208: TP=${tp} FP=${fp} FN=${fn} sensibilidad=${(sensitivity * 100).toFixed(2)}% PPV=${(ppv * 100).toFixed(2)}% FC picos=${hrPeaks.toFixed(2)} lpm FC espectro=${hrSpectrum.toFixed(2)} lpm`,
  );
  assert.ok(tp > 0, `tp=${tp}`);
  assert.ok(Number.isFinite(sensitivity) && Number.isFinite(ppv));
  assert.ok(Number.isFinite(hrPeaks) && Number.isFinite(hrSpectrum));
});

test("H4: matchBeats unitario", () => {
  const r1 = matchBeats([100, 300, 520, 900], [110, 300, 700], 54);
  assert.equal(r1.tp, 2);
  assert.equal(r1.fp, 2);
  assert.equal(r1.fn, 1);
  assert.ok(Math.abs(r1.sensitivity - 2 / 3) < 1e-12);
  assert.ok(Math.abs(r1.ppv - 0.5) < 1e-12);

  const r2 = matchBeats([], [5], 54);
  assert.equal(r2.sensitivity, 0);
  assert.equal(r2.ppv, 0);
});

test("H5: detector sintetico con ruido controlado", () => {
  const L = 20 * FS;
  const sigmaSamples = (10 / 1000) * FS;
  const centers = [];
  for (let center = 144; center < L - 72; center += 288) centers.push(center);

  const signal = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    let v = 0;
    for (const c of centers) {
      const dx = i - c;
      v += Math.exp(-(dx * dx) / (2 * sigmaSamples * sigmaSamples));
    }
    signal[i] = v;
  }
  const noise = lcgNoise(1, L, 0.01);
  for (let i = 0; i < L; i++) signal[i] += noise[i];

  const peaks = detectRPeaks(signal, FS);
  assert.equal(centers.length, 25);
  assert.equal(peaks.length, 25, `se detectaron ${peaks.length} picos`);

  let maxErr = 0;
  for (let k = 0; k < peaks.length; k++) {
    maxErr = Math.max(maxErr, Math.abs(peaks[k] - centers[k]));
  }
  console.log(`H5 error maximo respecto al centro: ${maxErr} muestras`);
  assert.ok(maxErr <= 2, `error maximo: ${maxErr} muestras`);
});

test("H6: heartRate unitario", () => {
  const peaks = [];
  for (let i = 0; i < 10; i++) peaks.push(i * 288);
  const hr = heartRate(peaks, FS);
  assert.ok(Math.abs(hr - 75) < 1e-9, `hr=${hr}`);
  assert.throws(() => heartRate([100], FS), Error);
});
