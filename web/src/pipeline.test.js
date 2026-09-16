import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultControls, activeGain, buildSignal, createDataStore } from "./pipeline.js";

function loadJson(name) {
  return JSON.parse(
    readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), "utf-8"),
  );
}

const record100 = loadJson("100");
const noises = {
  bw: loadJson("noise_bw").samples,
  ma: loadJson("noise_ma").samples,
  em: loadJson("noise_em").samples,
};

test("P1: sin ruido ni filtros", () => {
  const controls = defaultControls();
  const { noisy, filtered, snr, filtersActive } = buildSignal(record100, noises, controls);
  for (let i = 0; i < record100.samples.length; i++) {
    assert.equal(noisy[i], record100.samples[i]);
  }
  assert.equal(filtered, noisy);
  assert.equal(snr.before, Infinity);
  assert.equal(filtersActive, false);
});

test("P2: 60 Hz + notch (F3-5 usa F2-3)", () => {
  const controls = defaultControls();
  controls.gains.powerline = 0.3;
  controls.filters.notch = true;
  const { snr } = buildSignal(record100, noises, controls);
  console.log(`P2 SNR: antes ${snr.before.toFixed(2)} dB, despues ${snr.after.toFixed(2)} dB`);
  assert.ok(snr.after - snr.before >= 10, `mejora insuficiente: ${snr.after - snr.before} dB`);
});

test("P3: bw + pasa altas (F2-4)", () => {
  const controls = defaultControls();
  controls.gains.bw = 1;
  controls.filters.highpass = true;
  const { snr } = buildSignal(record100, noises, controls);
  console.log(`P3 SNR: antes ${snr.before.toFixed(2)} dB, despues ${snr.after.toFixed(2)} dB`);
  assert.ok(snr.after - snr.before >= 10, `mejora insuficiente: ${snr.after - snr.before} dB`);
});

test("P4: cache de referencia y controls sin mutar", () => {
  const cache = new Map();
  const controls = defaultControls();
  controls.filters.notch = true;
  controls.gains.bw = 0.2;

  const snapshot1 = JSON.parse(JSON.stringify(controls));
  buildSignal(record100, noises, controls, cache);
  assert.deepEqual(controls, snapshot1);

  controls.gains.bw = 0.6;
  buildSignal(record100, noises, controls, cache);
  assert.equal(cache.size, 1);

  controls.filters.lowpass = true;
  const snapshot2 = JSON.parse(JSON.stringify(controls));
  buildSignal(record100, noises, controls, cache);
  assert.deepEqual(controls, snapshot2);
  assert.equal(cache.size, 2);
});

test("P5: activeGain", () => {
  assert.equal(activeGain({ notch: false, highpass: false, lowpass: false }), null);
  const g = activeGain({ notch: true, highpass: true, lowpass: true });
  assert.equal(g(60), 0);
  assert.equal(g(10), 1);
  assert.equal(g(0.2), 0);
  assert.equal(g(80), 0);
});

test("P6: createDataStore con fetch falso", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes("noise_em")) {
      return { ok: false };
    }
    return { ok: true, json: async () => ({ samples: [1, 2, 3] }) };
  };

  const store = createDataStore("/base/", fakeFetch);
  await store.loadRecord("100");
  await store.loadRecord("100");
  const recordCalls = calls.filter((u) => u === "/base/data/100.json");
  assert.equal(recordCalls.length, 1);

  await assert.rejects(
    () => store.loadNoises(),
    (err) => err.message === "No se encontró data/noise_em.json. Ejecuta data/export_records.py",
  );

  assert.ok(calls.includes("/base/data/noise_bw.json"));
  assert.ok(calls.includes("/base/data/noise_ma.json"));
  assert.ok(calls.includes("/base/data/noise_em.json"));
});
