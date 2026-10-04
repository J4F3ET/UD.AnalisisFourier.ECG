import * as THREE from "three";
import { createSignalSpectrumView, BANDS } from "./signalSpectrumScene.js";

const CAMERA_POSE = { position: [2.8, 3.3, 24], target: [2.8, 0.95, 2] };

function formatStatsLines(stats) {
  if (!stats) return "Cargando datos…";
  return (
    `Pico dominante: ${stats.peakHz.toFixed(2)} Hz\n` +
    `Pico en banda cardiaca (0.7–3 Hz): ${stats.hrPeakHz.toFixed(2)} Hz\n` +
    `Amplitud en 59–61 Hz: ${stats.amp60.toFixed(3)} mV\n` +
    `Resolución: ${stats.resolution.toFixed(3)} Hz`
  );
}

function createBaseScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090f);
  scene.fog = new THREE.Fog(0x07090f, 18, 40);
  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const light = new THREE.DirectionalLight(0xffffff, 1.2);
  light.position.set(5, 10, 8);
  scene.add(light);
  const grid = new THREE.GridHelper(12, 24, 0x2a3350, 0x161b2b);
  grid.position.y = -2;
  scene.add(grid);
  return scene;
}

function buildLegend(container) {
  const legend = document.createElement("div");
  legend.className = "legend";
  for (const band of BANDS) {
    const item = document.createElement("div");
    item.className = "legend-item";

    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.backgroundColor = `#${band.color.toString(16).padStart(6, "0")}`;

    const label = document.createElement("span");
    label.textContent = band.label;

    item.append(swatch, label);
    legend.appendChild(item);
  }
  container.appendChild(legend);
}

export function createSpectrumScene() {
  const view = createSignalSpectrumView({ showBands: true, showSecondary: false });
  const object3d = createBaseScene();
  object3d.add(view.group);

  let ctx = null;
  let params = null;
  let stats = null;

  view.onStats((s) => {
    stats = s;
    if (ctx) ctx.statsEl.textContent = formatStatsLines(stats);
  });

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    buildLegend(ctx.controlsEl);
    ctx.statsEl.textContent = formatStatsLines(stats);
  }

  function exit() {
    ctx = null;
  }

  function setParams(nextParams) {
    params = nextParams;
    view.setSignal(params.noisy, params.record.fs);
  }

  return {
    id: "spectrum",
    title: "Escena 3 · El espectro",
    text:
      "El espectro muestra qué frecuencias contiene la señal. Cada tipo de ruido ocupa una zona distinta: la deriva está en las frecuencias más lentas, el músculo en las más rápidas y la corriente del enchufe en una línea justo en 60 Hz. Las bandas de colores te ayudan a ubicarlos.",
    object3d,
    hotspots: [
    { concept: "deriva", position: [1.4, 2.9, 1.7] },
    { concept: "musculo", position: [7.5, 2.9, 1.7] },
    { concept: "red60", position: [6.4, 3.7, 1.7] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => stats,
  };
}
