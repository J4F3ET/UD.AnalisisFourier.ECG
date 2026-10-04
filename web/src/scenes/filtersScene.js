import { createBaseScene } from "./visualKit.js";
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
      "Como cada ruido vive en una zona del espectro, se puede quitar apagando esa zona. Eso es un filtro. La línea gris es la señal con ruido y la roja es la señal ya filtrada. Activa los filtros y mira cómo mejora la señal; el número SNR dice cuánto.",
    object3d,
    hotspots: [
    { concept: "filtro", position: [7.8, 4.8, 0] },
    { concept: "snr", position: [6.4, -1.2, 2] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => (stats ? { ...stats, snr: params ? params.snr : undefined } : null),
  };
}
