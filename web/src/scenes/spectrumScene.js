import { createBaseScene } from "./visualKit.js";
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
    mobileShift: 0.15, // en celular: recentra lo que en escritorio queda a la derecha del panel
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => stats,
  };
}
