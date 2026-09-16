import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mixSignal, POWERLINE_HZ } from "./noise.js";
import { amplitudeSpectrum } from "./fft.js";

const FS = 360;

function loadSamples(name) {
  const data = JSON.parse(
    readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf-8"),
  );
  return data.samples;
}

const ecg100 = loadSamples("100.json");
const bw = loadSamples("noise_bw.json");
const ma = loadSamples("noise_ma.json");
const em = loadSamples("noise_em.json");

function peakInBand(freqs, amps, loHz, hiHz) {
  let peak = -1;
  for (let k = 0; k < freqs.length; k++) {
    if (freqs[k] < loHz || freqs[k] > hiHz) continue;
    if (peak === -1 || amps[k] > amps[peak]) peak = k;
  }
  return peak;
}

test("N1: ganancias en 0 deja el ECG intacto", () => {
  const out = mixSignal(ecg100, { bw, ma, em }, {}, FS);
  assert.equal(out.length, 108000);
  for (let i = 0; i < out.length; i++) {
    assert.equal(out[i], ecg100[i]);
  }
});

test("N2: interferencia de 60 Hz visible con ventana de Hann", () => {
  const segment = ecg100.slice(0, 2880);
  const mixed = mixSignal(segment, {}, { powerline: 0.3 }, FS);
  const { freqs, amps } = amplitudeSpectrum(mixed, FS, { window: "hann" });
  const peak = peakInBand(freqs, amps, 55, 65);
  assert.ok(peak !== -1, "no hay bins en la banda 55-65 Hz");
  assert.ok(Math.abs(freqs[peak] - 60) < 0.1, `pico en ${freqs[peak]} Hz`);
  assert.ok(Math.abs(amps[peak] - 0.3) < 0.03, `amplitud ${amps[peak]}`);
});

test("N3: control sin 60 Hz no muestra pico significativo", () => {
  const segment = ecg100.slice(0, 2880);
  const mixed = mixSignal(segment, {}, {}, FS);
  const { freqs, amps } = amplitudeSpectrum(mixed, FS, { window: "hann" });
  const peak = peakInBand(freqs, amps, 55, 65);
  assert.ok(peak !== -1, "no hay bins en la banda 55-65 Hz");
  assert.ok(amps[peak] < 0.03, `amplitud ${amps[peak]}`);
});

test("N4: suma lineal de ruido real", () => {
  const zeros = new Float64Array(108000);
  const out = mixSignal(zeros, { bw, ma }, { bw: 1, ma: 0.5 }, FS);
  for (let i = 0; i < out.length; i++) {
    const expected = bw[i] + 0.5 * ma[i];
    assert.ok(Math.abs(out[i] - expected) < 1e-12, `i=${i}: ${out[i]} vs ${expected}`);
  }

  const onlyPowerline = mixSignal(zeros, {}, { powerline: 0.3 }, FS);
  for (const i of [0, 1, 1000, 107999]) {
    const expected = 0.3 * Math.sin((2 * Math.PI * 60 * i) / FS);
    assert.ok(
      Math.abs(onlyPowerline[i] - expected) < 1e-12,
      `i=${i}: ${onlyPowerline[i]} vs ${expected}`,
    );
  }
});

test("N5: longitud minima entre ecg y ruidos", () => {
  const ecgShort = Array.from({ length: 100 }, (_, i) => i);
  const shortBw = Array.from({ length: 80 }, () => 0);
  const longBw = Array.from({ length: 120 }, () => 0);

  const outShort = mixSignal(ecgShort, { bw: shortBw }, { bw: 0 }, FS);
  assert.equal(outShort.length, 80);

  const outLong = mixSignal(ecgShort, { bw: longBw }, { bw: 0 }, FS);
  assert.equal(outLong.length, 100);
});

test("N6: errores y constante", () => {
  assert.equal(POWERLINE_HZ, 60);
  assert.throws(() => mixSignal([1, 2, 3], {}, { em: 1 }, FS));
  assert.throws(() => mixSignal([1, 2, 3], {}, {}, undefined));
  assert.throws(() => mixSignal([1, 2, 3], {}, {}, 0));
});
