// Exporta los resultados del pipeline JS a data/results/js_results.json,
// para validarlos contra scipy (Fase 5). Se ejecuta con
// `node web/scripts/export_results.mjs` desde la raiz o desde `web/`:
// todas las rutas se resuelven con new URL(..., import.meta.url).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

import { buildSignal, defaultControls } from "../src/pipeline.js";
import { mixSignal } from "../src/dsp/noise.js";
import { spectralFilter, notch, highpass, lowpass, combine, snrDb } from "../src/dsp/filters.js";
import { detectRPeaks, matchBeats, heartRate, heartRateFromSpectrum } from "../src/dsp/heart.js";
import { nnFromAnnotations, nnFromPeaks, hrv } from "../src/dsp/hrv.js";
import { nextPowerOfTwo } from "../src/dsp/fft.js";

const FS = 360;
const EDGE_MARGIN_SAMPLES = 360;

const SCENARIOS = {
  notch: { gains: { powerline: 0.3 }, filters: { notch: true } },
  highpass: { gains: { bw: 1 }, filters: { highpass: true } },
  lowpass: { gains: { ma: 1 }, filters: { lowpass: true } },
  all: {
    gains: { bw: 1, ma: 1, em: 1, powerline: 0.3 },
    filters: { notch: true, highpass: true, lowpass: true },
  },
};

const FILTER_PARAMS = {
  notch: { f0: 60, halfWidth: 0.5, transition: 0.5 },
  highpass: { fc: 0.5, transition: 0.3 },
  lowpass: { fc: 40, transition: 5 },
};

const HRV_PARAMS = { interpFs: 4, window: "hann-symmetric", lf: [0.04, 0.15], hf: [0.15, 0.4] };

function loadJson(name) {
  return JSON.parse(
    readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), "utf-8"),
  );
}

function controlsFor(scenario) {
  const controls = defaultControls();
  Object.assign(controls.gains, scenario.gains);
  Object.assign(controls.filters, scenario.filters);
  return controls;
}

// Reproduce activeGain() de pipeline.js: mismo orden notch, highpass, lowpass.
function gainForFilters(filters) {
  const active = [];
  if (filters.notch) active.push(notch());
  if (filters.highpass) active.push(highpass());
  if (filters.lowpass) active.push(lowpass());
  return active.length ? combine(...active) : null;
}

function interiorSnr(record, noises, scenario) {
  const { fs, samples } = record;
  const noisy = mixSignal(samples, noises, scenario.gains, fs);
  const gain = gainForFilters(scenario.filters);

  let filtered;
  let reference;
  if (gain) {
    filtered = spectralFilter(noisy, fs, gain);
    reference = spectralFilter(samples, fs, gain);
  } else {
    filtered = noisy;
    reference = samples;
  }

  const lo = EDGE_MARGIN_SAMPLES;
  const hi = samples.length - EDGE_MARGIN_SAMPLES;
  const refInterior = reference.slice(lo, hi);
  const noisyInterior = noisy.slice(lo, hi);
  const filteredInterior = filtered.slice(lo, hi);

  return {
    before: snrDb(refInterior, noisyInterior),
    after: snrDb(refInterior, filteredInterior),
  };
}

function buildRecordResults(recordName, noises) {
  const record = loadJson(recordName);
  const { fs, samples, beats } = record;

  const snr = {};
  for (const [scenarioName, scenario] of Object.entries(SCENARIOS)) {
    const controls = controlsFor(scenario);
    const full = buildSignal(record, noises, controls).snr;
    const interior = interiorSnr(record, noises, scenario);
    snr[scenarioName] = { full, interior };
  }

  const peaks = detectRPeaks(samples, fs);
  const detector = matchBeats(peaks, beats.map((b) => b.sample));
  const heartRateResult = {
    peaks: heartRate(peaks, fs),
    spectrum: heartRateFromSpectrum(samples, fs),
  };

  const ann = nnFromAnnotations(beats, fs);
  const hrvAnn = hrv(ann.times, ann.intervals);
  const t0 = ann.times[0];
  const tEnd = ann.times[ann.times.length - 1];
  const nInterp = Math.floor((tEnd - t0) * 4) + 1;
  const nfft = nextPowerOfTwo(nInterp);
  const hrvAnnotations = {
    ...hrvAnn,
    beatsUsed: ann.beatsUsed,
    nInterp,
    nfft,
  };

  const det = nnFromPeaks(peaks, fs);
  const hrvDetector = hrv(det.times, det.intervals);

  console.log(
    `${recordName}: detector TP=${detector.tp} FP=${detector.fp} FN=${detector.fn} ` +
      `sens=${detector.sensitivity.toFixed(4)} PPV=${detector.ppv.toFixed(4)} ` +
      `FC picos=${heartRateResult.peaks.toFixed(2)} FC espectro=${heartRateResult.spectrum.toFixed(2)} ` +
      `LF/HF anotaciones=${hrvAnnotations.lfHf.toFixed(5)} LF/HF detector=${hrvDetector.lfHf.toFixed(5)}`,
  );

  return { snr, detector, heartRate: heartRateResult, hrvAnnotations, hrvDetector };
}

function main() {
  const noises = {
    bw: loadJson("noise_bw").samples,
    ma: loadJson("noise_ma").samples,
    em: loadJson("noise_em").samples,
  };

  const records = {
    "100": buildRecordResults("100", noises),
    "208": buildRecordResults("208", noises),
  };

  const output = {
    generatedBy: "web/scripts/export_results.mjs",
    fs: FS,
    edgeMarginSamples: EDGE_MARGIN_SAMPLES,
    scenarios: SCENARIOS,
    filterParams: FILTER_PARAMS,
    hrvParams: HRV_PARAMS,
    records,
  };

  const outDir = new URL("../../data/results/", import.meta.url);
  mkdirSync(outDir, { recursive: true });
  const outFile = new URL("js_results.json", outDir);
  writeFileSync(outFile, JSON.stringify(output, null, 2));
  console.log(`Escrito ${outFile.pathname}`);
}

main();
