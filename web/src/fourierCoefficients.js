// Coeficientes de la serie trigonometrica de Fourier de una ventana periodica:
//   x(t) = a0/2 + sum_{n>=1} ( a_n cos(2 pi n t / T) + b_n sin(2 pi n t / T) )
// calculados con la FFT: a_n = 2/N Re X[n], b_n = -2/N Im X[n], a0 = 2/N Re X[0].
// N debe ser potencia de 2. Se omite el armonico de Nyquist (n = N/2).
import { fft, ifft } from "./dsp/fft.js";

export function trigCoefficients(signal) {
  const N = signal.length;
  const re = Float64Array.from(signal);
  const im = new Float64Array(N);
  fft(re, im);
  const max = N / 2 - 1;
  const a = new Float64Array(max + 1); // a[0] = a0; a[n] = a_n
  const b = new Float64Array(max + 1); // b[0] = 0
  a[0] = re[0] / N * 2;
  for (let n = 1; n <= max; n++) {
    a[n] = (2 / N) * re[n];
    b[n] = (-2 / N) * im[n];
  }
  return { N, a, b, maxHarmonic: max };
}

// Suma de a0/2 y de los armonicos 1..count (sintesis por IFFT, O(N log N)).
export function reconstruct({ N, a, b, maxHarmonic }, count) {
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  re[0] = (a[0] * N) / 2;
  const top = Math.min(count, maxHarmonic);
  for (let n = 1; n <= top; n++) {
    re[n] = (a[n] * N) / 2;
    im[n] = (-b[n] * N) / 2;
    re[N - n] = re[n];
    im[N - n] = -im[n];
  }
  ifft(re, im);
  return re;
}
