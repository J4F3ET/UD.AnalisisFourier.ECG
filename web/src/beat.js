// Aislamiento de un unico latido del ECG para aplicarle la transformada de Fourier.
// Un latido es una senal NO periodica: se toma una ventana alrededor del pico R
// (muestra anotada), se le resta la linea base y se le aplica una rampa coseno
// en los bordes para que empiece y termine en cero. Fuera de la ventana la senal es cero.
// Las ventanas se miden en segundos y se convierten a muestras con la frecuencia del registro.

// Mediana de un array numerico (promedio de los dos centrales si la longitud es par).
function median(values) {
  const v = Float64Array.from(values).sort();
  const m = v.length;
  return m % 2 === 1 ? v[(m - 1) / 2] : (v[m / 2 - 1] + v[m / 2]) / 2;
}

// Duracion total de la ventana en segundos (before + after).
export function beatDuration({ before = 0.25, after = 0.45 } = {}) {
  return before + after;
}

// Corte de un latido: t (segundos, 0 en la onda R) y f (mV, con linea base restada y bordes a cero).
// Lanza Error si el indice no existe o si el corte se sale del registro.
export function isolateBeat(record, index, { before = 0.25, after = 0.45, taper = 0.02 } = {}) {
  const fs = record.fs;
  const dt = 1 / fs;
  const beats = record.beats ?? [];
  if (!Number.isInteger(index) || index < 0 || index >= beats.length) {
    throw new Error(`isolateBeat: indice de latido fuera de rango (${index}); el registro tiene ${beats.length} latidos`);
  }
  const r = beats[index].sample;
  const nb = Math.round(before * fs);
  const na = Math.round(after * fs);
  const L = nb + na;
  const start = r - nb;
  const end = r + na; // exclusivo
  if (start < 0 || end > record.samples.length) {
    throw new Error(`isolateBeat: el corte del latido ${index} (muestras ${start}..${end}) se sale del registro (${record.samples.length} muestras)`);
  }

  // Linea base: mediana conjunta de las primeras y ultimas 10 muestras del corte.
  const edge = [];
  for (let n = 0; n < 10; n++) edge.push(record.samples[start + n]);
  for (let n = L - 10; n < L; n++) edge.push(record.samples[start + n]);
  const baseline = median(edge);

  // Rampa coseno (medio Hann) de m muestras en cada borde: w(k) = 0.5 (1 - cos(pi k / m)), k = 0..m-1.
  const m = Math.min(Math.round(taper * fs), Math.floor(L / 2));
  const w = new Float64Array(L).fill(1);
  for (let k = 0; k < m; k++) {
    const g = 0.5 * (1 - Math.cos((Math.PI * k) / m));
    w[k] = g;
    w[L - 1 - k] = g;
  }

  const t = new Float64Array(L);
  const f = new Float64Array(L);
  for (let n = 0; n < L; n++) {
    t[n] = (n - nb) * dt;
    f[n] = (record.samples[start + n] - baseline) * w[n];
  }
  return { t, f, dt, rSample: r, t0: t[0] };
}

// Indice del primer latido con symbol "N" desde minIndex cuyo corte cabe entero en el registro.
// Lanza Error si no hay ninguno.
export function pickNormalBeat(record, { minIndex = 2, before = 0.25, after = 0.45 } = {}) {
  const fs = record.fs;
  const nb = Math.round(before * fs);
  const na = Math.round(after * fs);
  const beats = record.beats ?? [];
  for (let i = minIndex; i < beats.length; i++) {
    const b = beats[i];
    if (b.symbol !== "N") continue;
    if (b.sample - nb >= 0 && b.sample + na <= record.samples.length) return i;
  }
  throw new Error("pickNormalBeat: no hay ningun latido normal (N) con corte completo en el registro");
}
