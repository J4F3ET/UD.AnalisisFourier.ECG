// Filtros en el dominio de la frecuencia (notch, pasa altas, pasa bajas) y SNR.

import { fft, ifft, nextPowerOfTwo } from "./fft.js";

function cosStep(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

export function spectralFilter(signal, fs, gainFn) {
  if (!Number.isFinite(fs) || fs <= 0) throw new RangeError(`fs=${fs} debe ser finito > 0`);
  if (typeof gainFn !== "function") throw new TypeError("gainFn debe ser una funcion");
  const L = signal.length;
  if (!(L >= 1)) throw new RangeError(`signal.length=${L} debe ser >= 1`);

  let mean = 0;
  for (let i = 0; i < L; i++) mean += signal[i];
  mean /= L;

  const n = nextPowerOfTwo(L);
  const P = n - L;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < L; i++) re[i] = signal[i] - mean;

  // Relleno por reflejo repartido en los dos extremos, para que la senal
  // periodica que "ve" la FFT tambien sea continua en la vuelta n-1 -> 0.
  const a = Math.ceil(P / 2);
  const b = P - a;
  for (let j = 0; j < a; j++) re[L + j] = re[L - 2 - j];
  for (let j = 0; j < b; j++) re[n - 1 - j] = re[1 + j];

  fft(re, im);

  for (let k = 0; k < n; k++) {
    const kk = k <= n / 2 ? k : k - n;
    const f = Math.abs((kk * fs) / n);
    const g = gainFn(f);
    re[k] *= g;
    im[k] *= g;
  }

  ifft(re, im);

  const dcGain = gainFn(0);
  const out = new Float64Array(L);
  for (let i = 0; i < L; i++) out[i] = re[i] + mean * dcGain;
  return out;
}

export function notch(f0 = 60, halfWidth = 0.5, transition = 0.5) {
  if (!Number.isFinite(f0) || f0 < 0) throw new RangeError(`f0=${f0} debe ser finito >= 0`);
  if (!Number.isFinite(halfWidth) || halfWidth < 0) {
    throw new RangeError(`halfWidth=${halfWidth} debe ser >= 0`);
  }
  if (!Number.isFinite(transition) || transition <= 0) {
    throw new RangeError(`transition=${transition} debe ser > 0`);
  }
  return (f) => cosStep((Math.abs(f - f0) - halfWidth) / transition);
}

export function highpass(fc = 0.5, transition = 0.3) {
  if (!Number.isFinite(fc) || fc < 0) throw new RangeError(`fc=${fc} debe ser finito >= 0`);
  if (!Number.isFinite(transition) || transition <= 0) {
    throw new RangeError(`transition=${transition} debe ser > 0`);
  }
  return (f) => cosStep((f - fc) / transition);
}

export function lowpass(fc = 40, transition = 5) {
  if (!Number.isFinite(fc) || fc < 0) throw new RangeError(`fc=${fc} debe ser finito >= 0`);
  if (!Number.isFinite(transition) || transition <= 0) {
    throw new RangeError(`transition=${transition} debe ser > 0`);
  }
  return (f) => cosStep((fc - f) / transition);
}

export function combine(...gains) {
  return (f) => {
    let g = 1;
    for (const gain of gains) g *= gain(f);
    return g;
  };
}

export function snrDb(reference, test) {
  if (reference.length !== test.length) {
    throw new Error("reference y test deben tener la misma longitud");
  }
  let sigPower = 0;
  let errPower = 0;
  for (let i = 0; i < reference.length; i++) {
    sigPower += reference[i] * reference[i];
    const e = reference[i] - test[i];
    errPower += e * e;
  }
  if (errPower === 0) return Infinity;
  return 10 * Math.log10(sigPower / errPower);
}
