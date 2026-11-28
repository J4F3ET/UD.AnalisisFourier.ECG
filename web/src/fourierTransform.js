// Transformada de Fourier continua aproximada por muestreo y FFT.
//   F(w) = integral f(t) e^{-iwt} dt  ~  dt * sum_n f(t_n) e^{-i w t_n},  t_n = t0 + n dt
// Con M = padTo (potencia de 2) la FFT da X[k] = sum_n f_n e^{-2 pi i k n / M}.
// Como e^{-i w_k t_n} = e^{-2 pi i k n / M} para w_k = 2 pi k / (M dt), resulta
//   F(w_k) ~ dt * e^{-i w_k t0} * X[k].
import { fft, ifft, nextPowerOfTwo, isPowerOfTwo } from "./dsp/fft.js";

// Muestrea fn en [t0, t1) con paso dt.
export function sampleFunction(fn, t0, t1, dt) {
  const N = Math.max(0, Math.ceil((t1 - t0) / dt - 1e-9));
  const t = new Float64Array(N);
  const f = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    t[n] = t0 + n * dt;
    f[n] = fn(t[n]);
  }
  return { t, f };
}

// Devuelve la mitad no negativa (k = 0..M/2) del espectro aproximado.
// omega[k] = 2 pi k / (M dt) es ascendente y >= 0.
export function transformSamples(f, dt, { t0 = 0, padTo } = {}) {
  const N = f.length;
  const M = padTo ?? nextPowerOfTwo(4 * N);
  if (!isPowerOfTwo(M)) throw new Error(`padTo=${M} no es potencia de 2`);
  if (M < N) throw new Error(`padTo=${M} es menor que la longitud ${N}`);

  const re = new Float64Array(M);
  const im = new Float64Array(M);
  re.set(f);
  fft(re, im);

  const half = M / 2;
  const base = (2 * Math.PI) / (M * dt);
  const omega = new Float64Array(half + 1);
  const outRe = new Float64Array(half + 1);
  const outIm = new Float64Array(half + 1);
  const mag = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) {
    const w = base * k;
    omega[k] = w;
    // Factor de fase e^{-i w t0} = cos(w t0) - i sin(w t0)
    const c = Math.cos(w * t0);
    const s = -Math.sin(w * t0);
    const xr = re[k];
    const xi = im[k];
    outRe[k] = dt * (xr * c - xi * s);
    outIm[k] = dt * (xr * s + xi * c);
    mag[k] = Math.hypot(outRe[k], outIm[k]);
  }
  return { omega, re: outRe, im: outIm, mag };
}

// Filtro paso bajo ideal en frecuencia: anula los bins con |w| > omegaMax y
// devuelve la parte real de la IFFT recortada a la longitud de f.
export function inverseBandLimited(f, dt, omegaMax) {
  const N = f.length;
  const M = nextPowerOfTwo(N);
  const re = new Float64Array(M);
  const im = new Float64Array(M);
  re.set(f);
  fft(re, im);

  const half = M / 2;
  for (let k = 0; k < M; k++) {
    const kk = k <= half ? k : k - M; // frecuencia con signo del bin k
    const w = Math.abs((2 * Math.PI * kk) / (M * dt));
    if (w > omegaMax) {
      re[k] = 0;
      im[k] = 0;
    }
  }
  ifft(re, im);
  return re.slice(0, N);
}

export const analytic = {
  // f(t) = e^{-a t} u(t)  ->  F(w) = 1 / (a + i w)
  expDecay(a) {
    return {
      f: (t) => (t >= 0 ? Math.exp(-a * t) : 0),
      F: (w) => {
        const d = a * a + w * w;
        const re = a / d;
        const im = -w / d;
        return { re, im, mag: Math.sqrt(re * re + im * im) };
      },
    };
  },
  // f(t) = 1 si |t| <= T, 0 en otro caso  ->  F(w) = 2 sen(wT) / w, F(0) = 2T
  pulse(T) {
    return {
      f: (t) => (Math.abs(t) <= T + 1e-12 ? 1 : 0),
      F: (w) => {
        if (w === 0) return { re: 2 * T, im: 0, mag: 2 * T };
        const re = (2 * Math.sin(w * T)) / w;
        return { re, im: 0, mag: Math.abs(re) };
      },
    };
  },
};
