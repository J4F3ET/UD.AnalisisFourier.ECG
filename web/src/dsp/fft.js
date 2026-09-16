// Transformada rapida de Fourier (FFT) iterativa radix-2 con inversion de bits.
// Complejidad O(N log N). N debe ser potencia de 2.
// Convencion igual a NumPy: fft sin escalar, ifft escalada por 1/N.

import { hann } from "./windows.js";

export function isPowerOfTwo(n) {
  return n > 0 && (n & (n - 1)) === 0;
}

export function nextPowerOfTwo(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

// Transforma en sitio los arreglos re e im.
function transform(re, im, inverse) {
  const n = re.length;
  if (n !== im.length) throw new Error("re e im deben tener la misma longitud");
  if (!isPowerOfTwo(n)) throw new Error(`N=${n} no es potencia de 2`);

  // 1. Reordenar por inversion de bits
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  // 2. Combinar mitades de tamano creciente
  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (sign * 2 * Math.PI) / size;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    const half = size >> 1;

    for (let start = 0; start < n; start += size) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < half; k++) {
        const a = start + k;
        const b = a + half;
        const tRe = curRe * re[b] - curIm * im[b];
        const tIm = curRe * im[b] + curIm * re[b];
        re[b] = re[a] - tRe;
        im[b] = im[a] - tIm;
        re[a] += tRe;
        im[a] += tIm;

        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function fft(re, im) {
  transform(re, im, false);
}

export function ifft(re, im) {
  transform(re, im, true);
}

// Espectro de amplitud de un solo lado.
// Rellena con ceros hasta potencia de 2. Devuelve frecuencias en Hz y amplitudes
// en las mismas unidades de la senal (una senoide de amplitud A da un pico ~A).
export function amplitudeSpectrum(signal, fs, options = {}) {
  const windowType = options.window ?? "none";
  if (windowType !== "none" && windowType !== "hann") {
    throw new Error(`options.window invalido: ${windowType}`);
  }

  const n = nextPowerOfTwo(signal.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);

  let normSum = signal.length;
  if (windowType === "hann") {
    const w = hann(signal.length);
    normSum = 0;
    for (let i = 0; i < w.length; i++) normSum += w[i];
    for (let i = 0; i < signal.length; i++) re[i] = signal[i] * w[i];
  } else {
    re.set(signal);
  }

  fft(re, im);

  const bins = n / 2;
  const freqs = new Float64Array(bins);
  const amps = new Float64Array(bins);
  for (let k = 0; k < bins; k++) {
    freqs[k] = (k * fs) / n;
    const scale = k === 0 ? 1 / normSum : 2 / normSum;
    amps[k] = Math.hypot(re[k], im[k]) * scale;
  }
  return { freqs, amps, resolution: fs / n };
}
