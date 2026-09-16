// Ventana de Hann y aplicacion sobre una senal.
// Sin imports: fft.js depende de este modulo sin ciclo.

export function hann(n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n=${n} debe ser un entero >= 0`);
  const w = new Float64Array(n);
  if (n === 1) {
    w[0] = 1;
    return w;
  }
  for (let i = 0; i < n; i++) {
    w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  }
  return w;
}

export function applyWindow(signal, w) {
  if (signal.length !== w.length) {
    throw new Error(
      `signal (${signal.length}) y w (${w.length}) deben tener la misma longitud`,
    );
  }
  const out = new Float64Array(signal.length);
  for (let i = 0; i < signal.length; i++) {
    out[i] = signal[i] * w[i];
  }
  return out;
}
