// Vista reutilizable: senal en el tiempo + espectro en 3D + bandas de frecuencia.
// Sin renderer, camara ni bucle propios: las escenas la integran en su propia THREE.Scene.
import * as THREE from "three";
import { amplitudeSpectrum } from "../dsp/fft.js";
import {
  PALETTE,
  makeFatLine,
  updateFatLine,
  disposeFatLine,
  makeLabel,
  disposeLabel,
} from "./visualKit.js";

const WINDOW_SECONDS = 8;
const MAX_FREQ = 100; // Hz mostrados en el espectro
const WIDTH = 12; // ancho en unidades de escena
const SPECTRUM_INTERVAL = 0.1; // s entre recalculos del espectro
const MIN_BAND_WIDTH = 0.15;
const BAR_HEIGHT_SCALE = 4;
// Corrimiento horizontal para que el panel izquierdo (~300 px a 1366 px de ancho)
// no tape las frecuencias bajas ni el inicio de la senal.
const CONTENT_OFFSET_X = 2.5;
const LABEL_HEIGHT_OFFSETS = { baseline: 0.9, muscle: 0.9, powerline: 1.7 };

export const BANDS = [
  { id: "baseline", label: "Línea base (< 0.5 Hz)", from: 0, to: 0.5, color: PALETTE.green },
  { id: "muscle", label: "Músculo (> 40 Hz)", from: 40, to: 100, color: PALETTE.violet },
  { id: "powerline", label: "Red eléctrica (60 Hz)", from: 59, to: 61, color: PALETTE.yellow },
];

function freqToX(f) {
  return (f / MAX_FREQ - 0.5) * WIDTH;
}

function makeMarker() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, BAR_HEIGHT_SCALE + 0.5, 0),
  ]);
  const material = new THREE.LineDashedMaterial({ color: PALETTE.yellow, dashSize: 0.15, gapSize: 0.1 });
  const line = new THREE.Line(geometry, material).computeLineDistances();
  line.position.x = freqToX(60);
  return line;
}

function bandExtents(band) {
  let x1 = freqToX(band.from);
  let x2 = freqToX(band.to);
  if (x2 - x1 < MIN_BAND_WIDTH) {
    const center = (x1 + x2) / 2;
    x1 = center - MIN_BAND_WIDTH / 2;
    x2 = center + MIN_BAND_WIDTH / 2;
  }
  return { width: x2 - x1, center: (x1 + x2) / 2 };
}

// Posiciones de la senal en el espacio del grupo: x de -WIDTH/2 a WIDTH/2, y = amplitud * 1.5.
function fillLinePositions(seg) {
  return (out) => {
    const last = seg.length - 1;
    for (let i = 0; i < seg.length; i++) {
      const o = i * 3;
      out[o] = (i / last - 0.5) * WIDTH;
      out[o + 1] = seg[i] * 1.5;
      out[o + 2] = 0;
    }
  };
}

// Color por altura: azul profundo en la base, cian claro arriba (sin pasar de blanco para no inundar el bloom).
const BAR_LOW = new THREE.Color(0x1d5f9a);
const BAR_HIGH = new THREE.Color(0x6fd2ff).multiplyScalar(0.7);
const barColor = new THREE.Color();

export function createSignalSpectrumView({ showBands = false, showSecondary = false } = {}) {
  const group = new THREE.Group();
  group.position.x = CONTENT_OFFSET_X;

  const signalGroup = new THREE.Group();
  signalGroup.position.set(0, 2.5, 0);
  group.add(signalGroup);

  const spectrumGroup = new THREE.Group();
  spectrumGroup.position.set(0, -2, 2);
  group.add(spectrumGroup);

  const marker = makeMarker();
  spectrumGroup.add(marker);

  const bandsGroup = new THREE.Group();
  bandsGroup.visible = showBands;
  spectrumGroup.add(bandsGroup);
  const bandMeshes = [];
  const bandSprites = [];
  for (const band of BANDS) {
    const { width, center } = bandExtents(band);
    const geometry = new THREE.PlaneGeometry(width, BAR_HEIGHT_SCALE + 0.5);
    const material = new THREE.MeshBasicMaterial({
      color: band.color,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(center, (BAR_HEIGHT_SCALE + 0.5) / 2, -0.3);
    bandsGroup.add(mesh);
    bandMeshes.push(mesh);

    const sprite = makeLabel(band.label, { color: band.color, alto: 0.75 });
    const labelHeight = LABEL_HEIGHT_OFFSETS[band.id] ?? 0.9;
    // La banda de linea base esta en el borde izquierdo: el rotulo se alinea a su inicio.
    const labelX = band.id === "baseline" ? center + 2.2 : center;
    sprite.position.set(labelX, BAR_HEIGHT_SCALE + labelHeight, -0.3);
    bandsGroup.add(sprite);
    bandSprites.push(sprite);
  }

  let signalLine = null;
  let secondaryLine = null;
  let bars = null;
  let barCount = 0;

  let primary = null;
  let secondary = null;
  let fs = 0;
  let windowSamples = 0;
  let segment = null;
  let secondarySegment = null;

  let elapsed = 0;
  let sinceSpectrum = SPECTRUM_INTERVAL;
  let onStatsFn = () => {};

  const dummy = new THREE.Object3D();

  function rebuildBuffers(newFs) {
    fs = newFs;
    windowSamples = Math.floor(WINDOW_SECONDS * fs);
    segment = new Float64Array(windowSamples);
    secondarySegment = new Float64Array(windowSamples);

    if (signalLine) {
      signalGroup.remove(signalLine);
      disposeFatLine(signalLine);
    }
    signalLine = makeFatLine(windowSamples, PALETTE.signal, { width: 3, glow: 1.5 });
    signalGroup.add(signalLine);

    if (secondaryLine) {
      signalGroup.remove(secondaryLine);
      disposeFatLine(secondaryLine);
      secondaryLine = null;
    }
    if (showSecondary) {
      secondaryLine = makeFatLine(windowSamples, PALETTE.gray, { width: 2, opacity: 0.6 });
      secondaryLine.position.z = -0.05;
      secondaryLine.visible = false;
      signalGroup.add(secondaryLine);
    }

    const { freqs } = amplitudeSpectrum(new Float64Array(windowSamples), fs);
    barCount = freqs.findIndex((f) => f > MAX_FREQ);
    if (barCount < 0) barCount = freqs.length;

    if (bars) {
      spectrumGroup.remove(bars);
      bars.geometry.dispose();
      bars.material.dispose();
    }
    const barWidth = (WIDTH / barCount) * 0.8;
    bars = new THREE.InstancedMesh(
      new THREE.BoxGeometry(barWidth, 1, barWidth * 4),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: PALETTE.spectrum,
        emissiveIntensity: 0.18,
        metalness: 0.3,
        roughness: 0.35,
      }),
      barCount,
    );
    bars.setColorAt(0, BAR_LOW);
    spectrumGroup.add(bars);
  }

  function setSignal(nextPrimary, nextFs, nextSecondary = null) {
    primary = nextPrimary;
    secondary = nextSecondary;
    if (nextFs !== fs) rebuildBuffers(nextFs);
    if (secondaryLine) secondaryLine.visible = showSecondary && !!secondary;
  }

  function fillSegment(source, target, start) {
    let mean = 0;
    for (let i = 0; i < windowSamples; i++) {
      const v = source[start + i];
      target[i] = v;
      mean += v;
    }
    mean /= windowSamples;
    for (let i = 0; i < windowSamples; i++) target[i] -= mean;
  }

  function updateSpectrum(start) {
    const { freqs, amps, resolution } = amplitudeSpectrum(segment, fs, { window: "hann" });
    let barMax = 1e-9;
    let peakHz = 0;
    let peakAmp = 0;
    let hrPeakHz = 0;
    let hrPeakAmp = -1;
    let amp60 = 0;
    for (let k = 0; k < barCount; k++) {
      const f = freqs[k];
      const a = amps[k];
      if (a > barMax) barMax = a;
      if (f >= 0.5 && f <= 100 && a > peakAmp) {
        peakAmp = a;
        peakHz = f;
      }
      if (f >= 0.7 && f <= 3 && a > hrPeakAmp) {
        hrPeakAmp = a;
        hrPeakHz = f;
      }
      if (f >= 59 && f <= 61 && a > amp60) amp60 = a;
    }
    for (let k = 0; k < barCount; k++) {
      const h = Math.max((amps[k] / barMax) * BAR_HEIGHT_SCALE, 0.001);
      dummy.position.set(freqToX(freqs[k]), h / 2, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      bars.setMatrixAt(k, dummy.matrix);
      barColor.lerpColors(BAR_LOW, BAR_HIGH, Math.min(h / BAR_HEIGHT_SCALE, 1));
      bars.setColorAt(k, barColor);
    }
    bars.instanceMatrix.needsUpdate = true;
    bars.instanceColor.needsUpdate = true;

    onStatsFn({
      peakHz,
      peakAmp,
      hrPeakHz,
      amp60,
      resolution,
      segmentStartSec: start / fs,
    });
  }

  function update(dt) {
    if (!primary || !fs) return;
    elapsed += dt;
    const len = primary.length;
    const range = len - 2 * fs - windowSamples;
    const start = fs + (Math.floor(elapsed * fs) % range);

    fillSegment(primary, segment, start);
    updateFatLine(signalLine, fillLinePositions(segment));

    if (secondary && secondaryLine) {
      fillSegment(secondary, secondarySegment, start);
      updateFatLine(secondaryLine, fillLinePositions(secondarySegment));
    }

    sinceSpectrum += dt;
    if (sinceSpectrum >= SPECTRUM_INTERVAL) {
      updateSpectrum(start);
      sinceSpectrum = 0;
    }
  }

  function dispose() {
    if (signalLine) disposeFatLine(signalLine);
    if (secondaryLine) disposeFatLine(secondaryLine);
    if (bars) {
      bars.geometry.dispose();
      bars.material.dispose();
    }
    marker.geometry.dispose();
    marker.material.dispose();
    for (const mesh of bandMeshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const sprite of bandSprites) disposeLabel(sprite);
  }

  return {
    group,
    setSignal,
    update,
    onStats: (fn) => {
      onStatsFn = fn;
    },
    setBandsVisible: (visible) => {
      bandsGroup.visible = visible;
    },
    dispose,
  };
}
