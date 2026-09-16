import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nnFromAnnotations, nnFromPeaks, hrv } from "./hrv.js";
import { detectRPeaks } from "./heart.js";

function loadRecord(name) {
  return JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf-8"));
}

test("V1: nnFromAnnotations unitario", () => {
  const beats = [
    { sample: 0, symbol: "N" },
    { sample: 300, symbol: "N" },
    { sample: 500, symbol: "V" },
    { sample: 800, symbol: "N" },
    { sample: 1100, symbol: "N" },
    { sample: 1400, symbol: "N" },
  ];
  const { times, intervals, beatsUsed } = nnFromAnnotations(beats, 100);
  assert.deepEqual(intervals, [3, 3, 3]);
  assert.deepEqual(times, [3, 11, 14]);
  assert.equal(beatsUsed, 5);
});

test("V2: nnFromPeaks unitario", () => {
  const peaks = [0, 288, 576, 864, 1000, 1152, 1440, 1728, 2016];
  const { times, intervals } = nnFromPeaks(peaks, 360);
  assert.equal(intervals.length, 6);
  for (const rr of intervals) {
    assert.ok(Math.abs(rr - 0.8) < 1e-9, `rr=${rr}`);
  }
  assert.equal(times.length, 6);
});

test("V3: HRV sintetica con escala correcta", () => {
  const rrFn = (t) =>
    0.8 + 0.05 * Math.sin(2 * Math.PI * 0.1 * t) + 0.03 * Math.sin(2 * Math.PI * 0.25 * t);
  const times = [];
  const intervals = [];
  let t = 0;
  while (t < 300) {
    const step = rrFn(t);
    t += step;
    times.push(t);
    intervals.push(step);
  }
  const result = hrv(times, intervals);
  console.log(
    `V3: LF=${result.lf.toFixed(1)} ms2, HF=${result.hf.toFixed(1)} ms2, LF/HF=${result.lfHf.toFixed(2)}, SDNN=${result.sdnn.toFixed(1)} ms`,
  );
  assert.ok(Math.abs(result.lf - 1250) / 1250 <= 0.1, `LF fuera de rango: ${result.lf}`);
  assert.ok(result.hf >= 315 && result.hf <= 495, `HF fuera de rango: ${result.hf}`);
  assert.ok(result.lfHf >= 2.5 && result.lfHf <= 4, `LF/HF fuera de rango: ${result.lfHf}`);
  assert.ok(Math.abs(result.sdnn - 41.2) / 41.2 <= 0.1, `SDNN fuera de rango: ${result.sdnn}`);
});

test("V4: HRV del registro 100 con anotaciones (F2-9)", () => {
  const record = loadRecord("100.json");
  const { times, intervals, beatsUsed } = nnFromAnnotations(record.beats, record.fs);
  const result = hrv(times, intervals);
  console.log(
    `V4 (100): intervalos=${intervals.length}, latidos=${beatsUsed}, SDNN=${result.sdnn.toFixed(1)} ms, RMSSD=${result.rmssd.toFixed(1)} ms, LF=${result.lf.toFixed(1)} ms2, HF=${result.hf.toFixed(1)} ms2, LF/HF=${result.lfHf.toFixed(3)}`,
  );
  assert.ok(Number.isFinite(result.lfHf) && result.lfHf > 0, `lfHf invalido: ${result.lfHf}`);
  assert.ok(result.sdnn > 0 && result.sdnn < 200, `sdnn fuera de rango: ${result.sdnn}`);
  assert.ok(result.rmssd > 0 && result.rmssd < 200, `rmssd fuera de rango: ${result.rmssd}`);
});

test("V5: HRV del registro 208 con anotaciones (F2-9)", () => {
  const record = loadRecord("208.json");
  const { times, intervals, beatsUsed } = nnFromAnnotations(record.beats, record.fs);
  const result = hrv(times, intervals);
  console.log(
    `V5 (208): intervalos=${intervals.length}, latidos=${beatsUsed}, SDNN=${result.sdnn.toFixed(1)} ms, RMSSD=${result.rmssd.toFixed(1)} ms, LF=${result.lf.toFixed(1)} ms2, HF=${result.hf.toFixed(1)} ms2, LF/HF=${result.lfHf.toFixed(3)}`,
  );
  assert.ok(beatsUsed <= 278, `beatsUsed excede 278: ${beatsUsed}`);
  assert.ok(Number.isFinite(result.lfHf) && result.lfHf > 0, `lfHf invalido: ${result.lfHf}`);
});

test("V6: integracion con el detector (100 y 208)", () => {
  for (const name of ["100.json", "208.json"]) {
    const record = loadRecord(name);
    const peaks = detectRPeaks(record.samples, record.fs);
    const { times, intervals } = nnFromPeaks(peaks, record.fs);
    const result = hrv(times, intervals);
    console.log(`V6 (${record.name}): LF/HF=${result.lfHf.toFixed(3)}`);
    assert.ok(Number.isFinite(result.lfHf) && result.lfHf > 0, `lfHf invalido para ${name}: ${result.lfHf}`);
  }
});
