// Pipeline puro (sin three ni DOM): construye la senal mostrada a partir de
// los controles del usuario y carga los datos con cache de promesas.

import { mixSignal } from "./dsp/noise.js";
import { spectralFilter, notch, highpass, lowpass, combine, snrDb } from "./dsp/filters.js";

export const NOISE_NAMES = ["bw", "ma", "em"];
export const GAIN_LIMITS = { bw: 1, ma: 1, em: 1, powerline: 0.5 };

export function defaultControls() {
  return {
    gains: { bw: 0, ma: 0, em: 0, powerline: 0 },
    filters: { notch: false, highpass: false, lowpass: false },
  };
}

export function activeGain(filters) {
  const active = [];
  if (filters.notch) active.push(notch());
  if (filters.highpass) active.push(highpass());
  if (filters.lowpass) active.push(lowpass());
  if (active.length === 0) return null;
  return combine(...active);
}

export function buildSignal(record, noises, controls, cache = new Map()) {
  const { name, fs, samples } = record;
  const noisy = mixSignal(samples, noises, controls.gains, fs);
  const gain = activeGain(controls.filters);

  let filtered;
  let reference;
  let filtersActive;

  if (!gain) {
    filtered = noisy;
    reference = samples;
    filtersActive = false;
  } else {
    filtered = spectralFilter(noisy, fs, gain);
    const key = `${name}|${+controls.filters.notch}${+controls.filters.highpass}${+controls.filters.lowpass}`;
    if (cache.has(key)) {
      reference = cache.get(key);
    } else {
      reference = spectralFilter(samples, fs, gain);
      cache.set(key, reference);
    }
    filtersActive = true;
  }

  const snr = {
    before: snrDb(reference, noisy),
    after: snrDb(reference, filtered),
  };

  return { fs, noisy, filtered, snr, filtersActive };
}

export function createDataStore(baseUrl, fetchFn = globalThis.fetch) {
  const promises = new Map();

  function loadJson(name) {
    if (!promises.has(name)) {
      promises.set(
        name,
        fetchFn(`${baseUrl}data/${name}.json`).then((res) => {
          if (!res.ok) {
            throw new Error(`No se encontró data/${name}.json. Ejecuta data/export_records.py`);
          }
          return res.json();
        }),
      );
    }
    return promises.get(name);
  }

  function loadRecord(name) {
    return loadJson(name);
  }

  async function loadNoises() {
    const [bw, ma, em] = await Promise.all([
      loadJson("noise_bw"),
      loadJson("noise_ma"),
      loadJson("noise_em"),
    ]);
    return { bw: bw.samples, ma: ma.samples, em: em.samples };
  }

  return { loadRecord, loadNoises };
}
