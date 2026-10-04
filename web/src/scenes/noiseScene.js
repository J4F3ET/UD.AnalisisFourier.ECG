import * as THREE from "three";
import { createSignalSpectrumView } from "./signalSpectrumScene.js";

const CAMERA_POSE = { position: [0, 3, 16], target: [0, 0.5, 0] };

const SLIDERS = [
  { name: "bw", label: "Deriva de línea base", min: 0, max: 1, step: 0.05 },
  { name: "ma", label: "Ruido muscular", min: 0, max: 1, step: 0.05 },
  { name: "em", label: "Movimiento de electrodos", min: 0, max: 1, step: 0.05 },
  { name: "powerline", label: "Red eléctrica 60 Hz", min: 0, max: 0.5, step: 0.01 },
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

export function createNoiseScene() {
  const view = createSignalSpectrumView({ showBands: false, showSecondary: false });
  const object3d = createBaseScene();
  object3d.add(view.group);

  let ctx = null;
  let params = null;
  let stats = null;
  const sliderEls = {};

  view.onStats((s) => {
    stats = s;
    if (ctx) ctx.statsEl.textContent = formatStatsLines(stats);
  });

  function syncSliders() {
    if (!params) return;
    for (const { name } of SLIDERS) {
      const el = sliderEls[name];
      if (!el) continue;
      const value = params.controls.gains[name] ?? 0;
      el.input.value = String(value);
      el.output.textContent = value.toFixed(2);
    }
  }

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    for (const { name, label, min, max, step } of SLIDERS) {
      const wrapper = document.createElement("div");
      wrapper.className = "control";

      const caption = document.createElement("span");
      caption.textContent = label;

      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(params ? (params.controls.gains[name] ?? 0) : 0);

      const output = document.createElement("span");
      output.className = "control-value";
      output.textContent = Number(input.value).toFixed(2);

      input.addEventListener("input", () => {
        const value = Number(input.value);
        output.textContent = value.toFixed(2);
        ctx.actions.setGain(name, value);
      });

      wrapper.append(caption, input, output);
      ctx.controlsEl.appendChild(wrapper);
      sliderEls[name] = { input, output };
    }
    syncSliders();
    ctx.statsEl.textContent = formatStatsLines(stats);
  }

  function exit() {
    ctx = null;
    for (const key of Object.keys(sliderEls)) delete sliderEls[key];
  }

  function setParams(nextParams) {
    params = nextParams;
    view.setSignal(params.noisy, params.record.fs);
    if (ctx) syncSliders();
  }

  return {
    id: "noise",
    title: "Escena 2 · La señal con ruido",
    text:
      "Una señal real nunca llega limpia: se le mezcla ruido. Aquí a un ECG real le sumamos ruido de la respiración, de los músculos, del movimiento de los parches y de la corriente del enchufe (60 Hz). Mueve los controles y mira cómo cambia la señal arriba y su espectro abajo.",
    object3d,
    hotspots: [
    { concept: "senal", position: [7.8, 4.9, 0] },
    { concept: "ruido", position: [7.8, 0.8, 0] },
    { concept: "espectro", position: [-1.0, 0.8, 2] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => stats,
  };
}
