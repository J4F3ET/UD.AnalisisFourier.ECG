// Deteccion de picos R (Pan-Tompkins simplificado), emparejamiento con
// anotaciones y frecuencia cardiaca (por picos y por espectro).

import { amplitudeSpectrum } from "./fft.js";
import { spectralFilter, highpass, lowpass, combine } from "./filters.js";

export function detectRPeaks(signal, fs) {
  if (!Number.isFinite(fs) || fs <= 0) throw new RangeError(`fs=${fs} debe ser finito > 0`);

  const L = signal.length;
  const bp = spectralFilter(signal, fs, combine(highpass(3, 2), lowpass(17, 2)));

  // Derivada de 5 puntos.
  const d = new Float64Array(L);
  for (let i = 2; i < L - 2; i++) {
    d[i] = ((-bp[i - 2] - 2 * bp[i - 1] + 2 * bp[i + 1] + bp[i + 2]) * fs) / 8;
  }

  // Cuadrado.
  const sq = new Float64Array(L);
  for (let i = 0; i < L; i++) sq[i] = d[i] * d[i];

  // Integracion con ventana movil centrada, via sumas acumuladas.
  const W = Math.round(0.15 * fs);
  const half = W >> 1;
  const cumsum = new Float64Array(L + 1);
  for (let i = 0; i < L; i++) cumsum[i + 1] = cumsum[i] + sq[i];
  const integ = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    const lo = Math.max(0, i - half);
    const hi = Math.min(L, i - half + W);
    integ[i] = (cumsum[hi] - cumsum[lo]) / W;
  }

  // Umbral adaptativo.
  const refr = Math.round(0.2 * fs);
  const srch = Math.round(0.075 * fs);
  const m0End = Math.min(L, 2 * fs);
  let m0 = 0;
  for (let i = 0; i < m0End; i++) if (integ[i] > m0) m0 = integ[i];

  let SPKI = m0;
  let NPKI = 0;
  let THR = 0.5 * m0;
  let lastAccepted = -Infinity;
  const peaks = [];

  for (let i = 1; i < L - 1; i++) {
    if (!(integ[i] > integ[i - 1] && integ[i] >= integ[i + 1])) continue;
    const v = integ[i];

    if (v > THR && i - lastAccepted > refr) {
      const jLo = Math.max(0, i - srch);
      const jHi = Math.min(L - 1, i + srch);
      let best = jLo;
      let bestAbs = Math.abs(bp[jLo]);
      for (let j = jLo + 1; j <= jHi; j++) {
        const a = Math.abs(bp[j]);
        if (a > bestAbs) {
          bestAbs = a;
          best = j;
        }
      }

      if (peaks.length > 0 && best - peaks[peaks.length - 1] <= refr) {
        continue;
      }

      peaks.push(best);
      lastAccepted = i;
      SPKI = 0.125 * v + 0.875 * SPKI;
    } else {
      NPKI = 0.125 * v + 0.875 * NPKI;
    }

    THR = NPKI + 0.25 * (SPKI - NPKI);
  }

  return peaks;
}

export function matchBeats(detected, annotated, toleranceSamples = 54) {
  let i = 0;
  let j = 0;
  let tp = 0;
  while (i < detected.length && j < annotated.length) {
    const diff = detected[i] - annotated[j];
    if (Math.abs(diff) <= toleranceSamples) {
      tp++;
      i++;
      j++;
    } else if (diff < 0) {
      i++;
    } else {
      j++;
    }
  }

  const fp = detected.length - tp;
  const fn = annotated.length - tp;
  const sensitivity = tp + fn === 0 ? 0 : tp / (tp + fn);
  const ppv = tp + fp === 0 ? 0 : tp / (tp + fp);

  return { tp, fp, fn, sensitivity, ppv };
}

export function heartRate(peaks, fs) {
  if (peaks.length < 2) throw new Error("se necesitan al menos 2 picos");
  const rr = [];
  for (let i = 1; i < peaks.length; i++) rr.push((peaks[i] - peaks[i - 1]) / fs);
  rr.sort((a, b) => a - b);
  const mid = rr.length >> 1;
  const median = rr.length % 2 === 0 ? (rr[mid - 1] + rr[mid]) / 2 : rr[mid];
  return 60 / median;
}

export function heartRateFromSpectrum(signal, fs) {
  const { freqs, amps } = amplitudeSpectrum(signal, fs, { window: "hann" });
  let peak = -1;
  for (let k = 0; k < freqs.length; k++) {
    if (freqs[k] < 0.7 || freqs[k] > 3) continue;
    if (peak === -1 || amps[k] > amps[peak]) peak = k;
  }
  return freqs[peak] * 60;
}
