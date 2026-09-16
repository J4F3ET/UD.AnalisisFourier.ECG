// Intervalos NN y variabilidad de la frecuencia cardiaca (HRV).
// Unidades: times/intervals de entrada en s; sdnn y rmssd en ms; lf y hf en ms^2.

import { fft, nextPowerOfTwo } from "./fft.js";
import { hann } from "./windows.js";

export function nnFromAnnotations(beats, fs) {
  const times = [];
  const intervals = [];
  const used = new Set();
  for (let i = 1; i < beats.length; i++) {
    if (beats[i].symbol === "N" && beats[i - 1].symbol === "N") {
      intervals.push((beats[i].sample - beats[i - 1].sample) / fs);
      times.push(beats[i].sample / fs);
      used.add(i - 1);
      used.add(i);
    }
  }
  return { times, intervals, beatsUsed: used.size };
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function nnFromPeaks(peaks, fs) {
  const m = peaks.length - 1;
  const rr = new Array(m);
  const t = new Array(m);
  for (let i = 0; i < m; i++) {
    rr[i] = (peaks[i + 1] - peaks[i]) / fs;
    t[i] = peaks[i + 1] / fs;
  }

  const times = [];
  const intervals = [];
  for (let i = 0; i < m; i++) {
    const lo = Math.max(0, i - 5);
    const hi = Math.min(m - 1, i + 5);
    const med = median(rr.slice(lo, hi + 1));
    if (Math.abs(rr[i] - med) <= 0.2 * med) {
      times.push(t[i]);
      intervals.push(rr[i]);
    }
  }
  return { times, intervals };
}

function interpolateLinear(times, intervals, fsOut) {
  const t0 = times[0];
  const tEnd = times[times.length - 1];
  const n = Math.floor((tEnd - t0) * fsOut) + 1;
  const out = new Float64Array(n);
  let idx = 0;
  for (let j = 0; j < n; j++) {
    const t = t0 + j / fsOut;
    if (t <= times[0]) {
      out[j] = intervals[0];
      continue;
    }
    if (t >= times[times.length - 1]) {
      out[j] = intervals[intervals.length - 1];
      continue;
    }
    while (idx < times.length - 2 && times[idx + 1] < t) idx++;
    const t1 = times[idx];
    const t2 = times[idx + 1];
    const v1 = intervals[idx];
    const v2 = intervals[idx + 1];
    out[j] = v1 + ((v2 - v1) * (t - t1)) / (t2 - t1);
  }
  return out;
}

export function hrv(times, intervals) {
  if (times.length !== intervals.length) {
    throw new Error("times e intervals deben tener la misma longitud");
  }
  if (intervals.length < 3) {
    throw new Error("se requieren al menos 3 intervalos");
  }

  const count = intervals.length;
  const mean = intervals.reduce((a, b) => a + b, 0) / count;
  let sumSq = 0;
  for (const x of intervals) sumSq += (x - mean) * (x - mean);
  const sdnn = Math.sqrt(sumSq / (count - 1)) * 1000;

  let sumDiffSq = 0;
  for (let i = 1; i < count; i++) {
    const d = intervals[i] - intervals[i - 1];
    sumDiffSq += d * d;
  }
  const rmssd = Math.sqrt(sumDiffSq / (count - 1)) * 1000;

  const fsInterp = 4;
  const resampled = interpolateLinear(times, intervals, fsInterp);
  const nSamples = resampled.length;
  let resampledMean = 0;
  for (const x of resampled) resampledMean += x;
  resampledMean /= nSamples;

  const w = hann(nSamples);
  let u = 0;
  for (const wi of w) u += wi * wi;

  const n = nextPowerOfTwo(nSamples);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < nSamples; i++) re[i] = (resampled[i] - resampledMean) * w[i];
  fft(re, im);

  const df = fsInterp / n;
  let lf = 0;
  let hf = 0;
  for (let k = 1; k < n / 2; k++) {
    const f = k * df;
    const p = (2 * (re[k] * re[k] + im[k] * im[k])) / (4 * u);
    if (f >= 0.04 && f < 0.15) lf += p * df;
    else if (f >= 0.15 && f < 0.4) hf += p * df;
  }
  lf *= 1e6;
  hf *= 1e6;

  return { count, sdnn, rmssd, lf, hf, lfHf: lf / hf };
}
