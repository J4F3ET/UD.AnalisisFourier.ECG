import { createBaseScene } from "./visualKit.js";
import { createSignalSpectrumView } from "./signalSpectrumScene.js";
import { createCheckpointCard } from "../math/checkpointCard.js";
import { filterTex } from "../math/formulas.js";

const CAMERA_POSE = { position: [0, 3, 16], target: [0, 0.5, 0] };

const CHECKPOINTS = {
  senal: {
    text: "El ECG con ruido (respiración, músculo, electrodos y 60 Hz de la red eléctrica).",
  },
  funcion: {
    text: "x(t): el ECG medido 360 veces por segundo, más el ruido que activaste en la escena anterior.",
    tex: "x(t)=s(t)+r(t)",
  },
  paraQue: {
    text: "Limpiar la señal para que el médico (y el detector de latidos) vea bien cada latido.",
  },
  queHacemos: {
    text: "Pasamos al espectro con la transformada, apagamos las frecuencias del ruido multiplicando por H(f) y volvemos.",
    tex: [
      filterTex(),
      "H(f)=\\begin{cases}0 & \\text{zona que se quita}\\\\ 1 & \\text{zona que se conserva}\\end{cases}",
    ],
  },
};

const COMO_SALE_TEX = "\\mathrm{SNR}_{dB}=10\\log_{10}\\frac{P_s}{P_r}";
const COMO_SALE_GENERIC =
  "Al terminar, la señal filtrada se compara con el ECG limpio y el SNR dice cuánto mejora.";
const COMO_SALE_SIN_RUIDO =
  "Activa ruido en la escena anterior y enciende un filtro para ver cuánto mejora la señal (SNR en dB).";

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

function snrValues(snr) {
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
  return { before: fmt(before), after: fmt(after), improvement };
}

function formatSnrLine(snr) {
  const v = snrValues(snr);
  return `SNR: antes ${v.before} dB · después ${v.after} dB · mejora ${v.improvement} dB`;
}

function hayRuido(controls) {
  return Object.values(controls.gains).some((g) => Number(g) > 0);
}

function hayFiltro(controls) {
  return CHECKBOXES.some(({ name }) => !!controls.filters[name]);
}

function comoSaleData(params) {
  if (!params) return { text: COMO_SALE_GENERIC, tex: COMO_SALE_TEX };
  if (!hayRuido(params.controls)) return { text: COMO_SALE_SIN_RUIDO, tex: COMO_SALE_TEX };
  const { before, after } = params.snr;
  if (!hayFiltro(params.controls) || !Number.isFinite(before) || !Number.isFinite(after)) {
    return { text: COMO_SALE_GENERIC, tex: COMO_SALE_TEX };
  }
  const v = snrValues(params.snr);
  return {
    text: `Con los filtros activos, el SNR pasa de ${v.before} dB a ${v.after} dB (mejora ${v.improvement} dB).`,
    tex: COMO_SALE_TEX,
  };
}

export function createFiltersScene() {
  const view = createSignalSpectrumView({ showBands: true, showSecondary: true });
  const object3d = createBaseScene();
  object3d.add(view.group);

  let ctx = null;
  let params = null;
  let stats = null;
  const checkboxEls = {};
  const card = createCheckpointCard({ ...CHECKPOINTS, comoSale: comoSaleData(null) });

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
    ctx.controlsEl.replaceChildren(card.el);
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
    card.update("comoSale", comoSaleData(params));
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
    mobileShift: 0.3, // en celular: recentra lo que en escritorio queda a la derecha del panel
    enter,
    exit,
    update: (dt) => view.update(dt),
    setParams,
    getStats: () => (stats ? { ...stats, snr: params ? params.snr : undefined } : null),
  };
}
