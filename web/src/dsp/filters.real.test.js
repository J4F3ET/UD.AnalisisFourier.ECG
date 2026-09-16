import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spectralFilter, notch, highpass, lowpass, combine, snrDb } from "./filters.js";
import { mixSignal } from "./noise.js";
import { amplitudeSpectrum } from "./fft.js";

const FS = 360;

function loadSamples(name) {
  const data = JSON.parse(
    readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf-8"),
  );
  return data.samples;
}

const ecg = loadSamples("100.json");
const bw = loadSamples("noise_bw.json");
const ma = loadSamples("noise_ma.json");
const em = loadSamples("noise_em.json");

function sumPowerAbove(signal, freqHz) {
  const { freqs, amps } = amplitudeSpectrum(signal, FS);
  let power = 0;
  for (let k = 0; k < freqs.length; k++) {
    if (freqs[k] > freqHz) power += amps[k] * amps[k];
  }
  return power;
}

test("R1: notch elimina la interferencia de 60 Hz real", () => {
  const noisy = mixSignal(ecg, {}, { powerline: 0.3 }, FS);
  const y = spectralFilter(noisy, FS, notch());
  const before = snrDb(ecg, noisy);
  const after = snrDb(ecg, y);
  console.log(`SNR notch: antes ${before.toFixed(2)} dB, despues ${after.toFixed(2)} dB, mejora ${(after - before).toFixed(2)} dB`);
  assert.ok(after - before >= 10, `mejora insuficiente: ${after - before} dB`);
});

test("R2: pasa altas elimina la deriva de bw", () => {
  const ref = spectralFilter(ecg, FS, highpass());
  const noisy = mixSignal(ecg, { bw }, { bw: 1 }, FS);
  const y = spectralFilter(noisy, FS, highpass());
  const before = snrDb(ref, noisy);
  const after = snrDb(ref, y);
  console.log(`SNR highpass: antes ${before.toFixed(2)} dB, despues ${after.toFixed(2)} dB, mejora ${(after - before).toFixed(2)} dB`);
  assert.ok(after - before >= 10, `mejora insuficiente: ${after - before} dB`);
});

test("R3: pasa bajas reduce la potencia de ma por encima de 45 Hz", () => {
  const ref = spectralFilter(ecg, FS, lowpass());
  const noisy = mixSignal(ecg, { ma }, { ma: 1 }, FS);
  const y = spectralFilter(noisy, FS, lowpass());

  const residualBefore = new Float64Array(noisy.length);
  for (let i = 0; i < noisy.length; i++) residualBefore[i] = noisy[i] - ecg[i];
  const residualAfter = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) residualAfter[i] = y[i] - ref[i];

  const powerBefore = sumPowerAbove(residualBefore, 45);
  const powerAfter = sumPowerAbove(residualAfter, 45);
  const reduction = (1 - powerAfter / powerBefore) * 100;
  assert.ok(reduction > 99, `reduccion de potencia insuficiente: ${reduction}%`);

  const before = snrDb(ref, noisy);
  const after = snrDb(ref, y);
  console.log(`SNR lowpass: antes ${before.toFixed(2)} dB, despues ${after.toFixed(2)} dB, mejora ${(after - before).toFixed(2)} dB`);
  assert.ok(after >= before, `SNR no mejoro: antes ${before}, despues ${after}`);
});

test("R4: combine con los tres filtros y todos los ruidos", () => {
  const gain = combine(highpass(), lowpass(), notch());
  const ref = spectralFilter(ecg, FS, gain);
  const noisy = mixSignal(ecg, { bw, ma, em }, { bw: 1, ma: 1, em: 1, powerline: 0.3 }, FS);
  const y = spectralFilter(noisy, FS, gain);
  const before = snrDb(ref, noisy);
  const after = snrDb(ref, y);
  console.log(`SNR combine: antes ${before.toFixed(2)} dB, despues ${after.toFixed(2)} dB, mejora ${(after - before).toFixed(2)} dB`);
  assert.ok(Number.isFinite(before), `SNR antes no finito: ${before}`);
  assert.ok(Number.isFinite(after), `SNR despues no finito: ${after}`);
  assert.ok(after > before, `SNR no mejoro: antes ${before}, despues ${after}`);
});

test("R5: tiempo de filtrado sobre 108000 muestras", () => {
  const gain = combine(highpass(), lowpass(), notch());
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    spectralFilter(ecg, FS, gain);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const median = times[1];
  console.log(`tiempo de filtrado (mediana de 3): ${median.toFixed(2)} ms`);
  assert.ok(median < 1000, `filtrado demasiado lento: ${median} ms`);
});
