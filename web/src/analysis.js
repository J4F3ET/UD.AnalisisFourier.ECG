// Analisis cardiaco puro (sin three ni DOM): detector, FC y HRV de un registro.
// Cacheado por nombre de registro para que las escenas no repitan FFTs grandes.
import { detectRPeaks, matchBeats, heartRate, heartRateFromSpectrum } from "./dsp/heart.js";
import { nnFromAnnotations, nnFromPeaks, hrv } from "./dsp/hrv.js";

const cache = new Map();

function safeHrv(nn) {
  try {
    return hrv(nn.times, nn.intervals);
  } catch {
    return null;
  }
}

export function analyzeRecord(record) {
  if (cache.has(record.name)) return cache.get(record.name);

  const { fs, samples, beats } = record;
  const peaks = detectRPeaks(samples, fs);
  const detector = matchBeats(peaks, beats.map((b) => b.sample));
  const nnAnn = nnFromAnnotations(beats, fs);
  const nnDet = nnFromPeaks(peaks, fs);

  const result = {
    name: record.name,
    description: record.description,
    fs,
    peaks,
    detector,
    hrPeaks: heartRate(peaks, fs),
    hrSpectrum: heartRateFromSpectrum(samples, fs),
    hrvAnnotated: safeHrv(nnAnn),
    hrvDetected: safeHrv(nnDet),
    nnAnnotated: nnAnn,
    nnDetected: nnDet,
  };
  cache.set(record.name, result);
  return result;
}
