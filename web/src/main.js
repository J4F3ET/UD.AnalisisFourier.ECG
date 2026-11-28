import { createSceneManager } from "./scenes/sceneManager.js";
import { createDataStore, defaultControls, GAIN_LIMITS, buildSignal } from "./pipeline.js";
import { createNoiseScene } from "./scenes/noiseScene.js";
import { createSpectrumScene } from "./scenes/spectrumScene.js";
import { createFiltersScene } from "./scenes/filtersScene.js";
import { createDiagnosisScene } from "./scenes/diagnosisScene.js";
import { createHeartScene } from "./scenes/heartScene.js";
import { createFourierSeriesScene } from "./scenes/fourierSeriesScene.js";
import { createHarmonicsScene } from "./scenes/harmonicsScene.js";
import { createTransformScene } from "./scenes/transformScene.js";
import { createWorldScene } from "./scenes/worldScene.js";
import { analyzeRecord } from "./analysis.js";

const RECORD_NAMES = ["100", "208"];

const canvas = document.getElementById("scene");
const recordSelect = document.getElementById("record");
const titleEl = document.getElementById("scene-title");
const textEl = document.getElementById("scene-text");
const counterEl = document.getElementById("scene-counter");
const controlsEl = document.getElementById("scene-controls");
const statsEl = document.getElementById("info");
const prevBtn = document.getElementById("prev");
const nextBtn = document.getElementById("next");

const store = createDataStore(import.meta.env.BASE_URL);
const cache = new Map();
const state = { recordName: "100", controls: defaultControls() };

const records = new Map();
let noises = null;
let rebuildScheduled = false;
let lastBuildMs = 0;

const actions = {
  setGain(name, value) {
    const limit = GAIN_LIMITS[name];
    state.controls.gains[name] = Math.max(0, Math.min(limit, value));
    scheduleRebuild();
  },
  setFilter(name, enabled) {
    state.controls.filters[name] = !!enabled;
    scheduleRebuild();
  },
  setRecord(name) {
    state.recordName = name;
    scheduleRebuild();
  },
  getState() {
    return {
      recordName: state.recordName,
      controls: {
        gains: { ...state.controls.gains },
        filters: { ...state.controls.filters },
      },
    };
  },
};

const manager = createSceneManager({
  canvas,
  titleEl,
  textEl,
  counterEl,
  controlsEl,
  statsEl,
  prevBtn,
  nextBtn,
  actions,
});

manager.add(createWorldScene());
manager.add(createHeartScene());
manager.add(createFourierSeriesScene());
manager.add(createHarmonicsScene());
manager.add(createTransformScene());
manager.add(createNoiseScene());
manager.add(createSpectrumScene());
manager.add(createFiltersScene());
manager.add(createDiagnosisScene());

function scheduleRebuild() {
  if (rebuildScheduled) return;
  rebuildScheduled = true;
  requestAnimationFrame(() => {
    rebuildScheduled = false;
    rebuild();
  });
}

async function ensureRecord(name) {
  if (!records.has(name)) {
    records.set(name, await store.loadRecord(name));
  }
  return records.get(name);
}

async function rebuild() {
  try {
    const record = await ensureRecord(state.recordName);
    if (!noises) noises = await store.loadNoises();
    if (record.name !== state.recordName) return;

    const analyses = {};
    for (const n of RECORD_NAMES) analyses[n] = analyzeRecord(await ensureRecord(n));
    if (record.name !== state.recordName) return;

    const start = performance.now();
    const built = buildSignal(record, noises, state.controls, cache);
    lastBuildMs = performance.now() - start;

    manager.broadcast({
      record: { name: record.name, description: record.description, fs: record.fs },
      controls: {
        gains: { ...state.controls.gains },
        filters: { ...state.controls.filters },
      },
      noisy: built.noisy,
      filtered: built.filtered,
      snr: built.snr,
      filtersActive: built.filtersActive,
      analyses,
    });
  } catch (err) {
    statsEl.textContent = err.message;
  }
}

recordSelect.addEventListener("change", () => actions.setRecord(recordSelect.value));

// En celular el panel es una hoja inferior plegable; empieza plegada para dejar ver la escena.
const panelEl = document.getElementById("panel");
const panelToggle = document.getElementById("panel-toggle");
const mobileQuery = window.matchMedia("(max-width: 760px)");
function setPanelCollapsed(collapsed) {
  panelEl.classList.toggle("collapsed", collapsed);
  panelToggle.setAttribute("aria-expanded", String(!collapsed));
  panelToggle.textContent = collapsed ? "Ver detalles ▴" : "Ocultar ▾";
}
panelToggle.addEventListener("click", () => setPanelCollapsed(!panelEl.classList.contains("collapsed")));
mobileQuery.addEventListener("change", (e) => setPanelCollapsed(e.matches));
setPanelCollapsed(mobileQuery.matches);

async function start() {
  try {
    await Promise.all([ensureRecord(state.recordName), store.loadNoises().then((n) => (noises = n))]);
    await rebuild();
    manager.start(0);
  } catch (err) {
    statsEl.textContent = err.message;
  }
}

start();

if (import.meta.env.DEV) {
  window.__ecg = {
    actions,
    manager,
    stats: () => manager.current()?.getStats() ?? null,
    lastBuildMs: () => lastBuildMs,
  };
}
