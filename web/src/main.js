import { createSignalSpectrumScene } from "./scenes/signalSpectrumScene.js";

const canvas = document.getElementById("scene");
const recordSelect = document.getElementById("record");
const powerlineCheck = document.getElementById("powerline");
const info = document.getElementById("info");

const view = createSignalSpectrumScene(canvas);
const cache = new Map();
let current = null;

async function loadRecord(name) {
  if (!cache.has(name)) {
    const res = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`);
    if (!res.ok) throw new Error(`No se encontró data/${name}.json. Ejecuta data/export_records.py`);
    cache.set(name, await res.json());
  }
  return cache.get(name);
}

async function selectRecord(name) {
  info.textContent = "Cargando datos…";
  try {
    current = await loadRecord(name);
    view.setRecord(current);
  } catch (err) {
    info.textContent = err.message;
  }
}

view.onStats(({ peakHz, resolution }) => {
  info.textContent =
    `${current.description}\n` +
    `Muestreo: ${current.fs} Hz · Nyquist: ${current.fs / 2} Hz\n` +
    `Resolución: ${resolution.toFixed(3)} Hz\n` +
    `Pico dominante: ${peakHz.toFixed(2)} Hz\n` +
    `Línea amarilla: 60 Hz`;
});

recordSelect.addEventListener("change", () => selectRecord(recordSelect.value));
powerlineCheck.addEventListener("change", () => view.setPowerline(powerlineCheck.checked));

selectRecord(recordSelect.value);
