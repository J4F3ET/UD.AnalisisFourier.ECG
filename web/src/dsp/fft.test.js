import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fft, ifft, amplitudeSpectrum, nextPowerOfTwo } from "./fft.js";

const fixtures = JSON.parse(
  readFileSync(new URL("./fixtures/numpy_fft.json", import.meta.url), "utf-8"),
);

const TOL = 1e-9;

for (const c of fixtures.cases) {
  test(`fft coincide con numpy: ${c.name}`, () => {
    const re = Float64Array.from(c.input);
    const im = new Float64Array(c.input.length);
    fft(re, im);
    for (let i = 0; i < re.length; i++) {
      assert.ok(Math.abs(re[i] - c.re[i]) < TOL, `re[${i}]: ${re[i]} vs ${c.re[i]}`);
      assert.ok(Math.abs(im[i] - c.im[i]) < TOL, `im[${i}]: ${im[i]} vs ${c.im[i]}`);
    }
  });
}

test("ifft(fft(x)) recupera la senal original", () => {
  const input = fixtures.cases[0].input;
  const re = Float64Array.from(input);
  const im = new Float64Array(input.length);
  fft(re, im);
  ifft(re, im);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(re[i] - input[i]) < TOL);
    assert.ok(Math.abs(im[i]) < TOL);
  }
});

test("amplitudeSpectrum encuentra un pico de 60 Hz con amplitud 1", () => {
  const fs = 360;
  const n = 720; // 2 s
  const signal = Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 60 * i) / fs));
  const { freqs, amps } = amplitudeSpectrum(signal, fs);
  let peak = 0;
  for (let k = 1; k < amps.length; k++) if (amps[k] > amps[peak]) peak = k;
  assert.ok(Math.abs(freqs[peak] - 60) < 0.5, `pico en ${freqs[peak]} Hz`);
  assert.ok(amps[peak] > 0.6, `amplitud ${amps[peak]}`);
});

test("rechaza longitudes que no son potencia de 2", () => {
  assert.throws(() => fft(new Float64Array(10), new Float64Array(10)));
});

test("nextPowerOfTwo", () => {
  assert.equal(nextPowerOfTwo(1), 1);
  assert.equal(nextPowerOfTwo(720), 1024);
  assert.equal(nextPowerOfTwo(1024), 1024);
});
