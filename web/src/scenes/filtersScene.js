import * as THREE from "three";
import { createSignalSpectrumView } from "./signalSpectrumScene.js";

const CAMERA_POSE = { position: [0, 3, 16], target: [0, 0.5, 0] };

const CHECKBOXES = [
  { name: "notch", label: "Quitar 60 Hz" },
  { name: "highpass", label: "Quitar línea base (< 0.5 Hz)" },
  { name: "lowpass", label: "Quitar > 40 Hz" },
];

function formatStatsLines(stats) {
  if (!stats) return "Cargando datos…";
  return (
    `Pico dominante: ${stats.peakHz.toFixed(2)} Hz\n` +
    `Pico en banda cardiaca (0.7–3 Hz): ${stats.hrPeakHz.toFixed(2)} Hz\n` +
    `Amplitud en 59–61 Hz: ${stats.amp60.toFixed(3)} mV\n` +
    `Resolución: ${stats.resolution.toFixed(3)} Hz`
  );
}

function formatSnrLine(snr) {
  const fmt = (v) => (Number.isFinite(v) ? v.toFixed(1) : "∞");
  const { before, after } = snr;
  let improvement;
  if (before === after) {
    improvement = "0.0";
  } else if (!Number.isFinite(after) && Number.isFinite(before)) {
    improvement = "∞";
  } else if (!Number.isFinite(before) && Number.isFinite(after)) {
    improvement = "-∞";
  } else {
    improvement = (after - before).toFixed(1);
  }
  return `SNR: antes ${fmt(before)} dB · después ${fmt(after)} dB · mejora ${improvement} dB`;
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

export function createFiltersScene() {
  const view = createSignalSpectrumView({ showBands: true, showSecondary: true });
  const object3d = createBaseScene();
  object3d.add(view.group);

  let ctx = null;
  let params = null;
  let stats = null;
  const checkboxEls = {};

  function renderStats() {
    if (!ctx) return;
    if (!stats || !params) {
      ctx.statsEl.textContent = formatStatsLines(stats);
      return;
    }
    ctx.statsEl.textContent = `${formatStatsLines(stats)}\n${formatSnrLine(params.snr)}`;
  }

  view.onStats((s) => {
    stats = s;
    renderStats();
  });

  function syncCheckboxes() {
    if (!params) return;
    for (const { name } of CHECKBOXES) {
      const el = checkboxEls[name];
      if (!el) continue;
      el.checked = !!params.controls.filters[name];
    }
  }

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    for (const { name, label } of CHECKBOXES) {
      const wrapper = document.createElement("label");
      wrapper.className = "check";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = params ? !!params.controls.filters[name] : false;
      input.addEventListener("change", () => {
        ctx.actions.setFilter(name, input.checked);
      });

      const caption = document.createElement("span");
      caption.textContent = label;

      wrapper.append(input, caption);
      ctx.controlsEl.appendChild(wrapper);
      checkboxEls[name] = input;
    }
    syncCheckboxes();
    renderStats();
  }

  function exit() {
    ctx = null;
    for (const key of Object.keys(checkboxEls)) delete checkboxEls[key];
  }

  function setParams(nextParams) {
    params = nextParams;
    view.setSignal(params.filtered, params.record.fs, params.noisy);
    if (ctx) {
      syncCheckboxes();
      renderStats();
    }
  }

  return {
    id: "filters",
    title: "Escena 4 · Los filtros",
    text:
      "Filtrar significa modificar el espectro: cada control multiplica las frecuencias no deseadas por una ganancia que baja suavemente a cero, sin cortes abruptos que distorsionen la señal. " +
      "La línea gris de fondo es la señal con ruido; la línea roja al frente es el resultado filtrado. " +
      "La SNR mide cuánto mejora la señal, pero el ruido muscular real se solapa con el espectro del ECG, así que el filtro pasa bajas limpia la señal visualmente sin mejorar mucho la SNR.",
    object3d,
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => (stats ? { ...stats, snr: params ? params.snr : undefined } : null),
  };
}
