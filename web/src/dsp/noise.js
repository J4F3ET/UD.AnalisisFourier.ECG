// Mezcla de ECG con ruidos reales (bw, ma, em) y una interferencia de linea de 60 Hz.

export const POWERLINE_HZ = 60;

export function mixSignal(ecg, noises = {}, gains = {}, fs) {
  if (!Number.isFinite(fs) || fs <= 0) {
    throw new RangeError(`fs debe ser un numero finito > 0, recibido: ${fs}`);
  }

  const gBw = gains.bw ?? 0;
  const gMa = gains.ma ?? 0;
  const gEm = gains.em ?? 0;
  const gPl = gains.powerline ?? 0;

  for (const [name, gain] of [
    ["bw", gBw],
    ["ma", gMa],
    ["em", gEm],
  ]) {
    if (gain !== 0 && noises[name] === undefined) {
      throw new Error(`falta noises.${name} para gains.${name} = ${gain}`);
    }
  }

  let length = ecg.length;
  if (noises.bw !== undefined) length = Math.min(length, noises.bw.length);
  if (noises.ma !== undefined) length = Math.min(length, noises.ma.length);
  if (noises.em !== undefined) length = Math.min(length, noises.em.length);

  const out = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    let value = ecg[i];
    if (gBw !== 0) value += gBw * noises.bw[i];
    if (gMa !== 0) value += gMa * noises.ma[i];
    if (gEm !== 0) value += gEm * noises.em[i];
    if (gPl !== 0) value += gPl * Math.sin((2 * Math.PI * POWERLINE_HZ * i) / fs);
    out[i] = value;
  }
  return out;
}
