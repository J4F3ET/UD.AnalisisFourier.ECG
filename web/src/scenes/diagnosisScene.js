import * as THREE from "three";
import { PALETTE, createBaseScene, makeFatLine, updateFatLine, disposeFatLine } from "./visualKit.js";

const CAMERA_POSE = { position: [2.5, 2.5, 17], target: [2.5, 1, 0] };
const WIDTH = 12;
const CONTENT_OFFSET_X = 2.5;
const REF_RR = 0.8; // s, centro vertical del tacograma
const Y_SCALE = 5;

const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "—");
const pct = (v) => `${(v * 100).toFixed(1)}%`;

function buildTable(analyses, activeName) {
  const table = document.createElement("table");
  table.className = "diag-table";
  const names = Object.keys(analyses);
  const rows = [
    ["Sensibilidad", (a) => pct(a.detector.sensitivity)],
    ["PPV", (a) => pct(a.detector.ppv)],
    ["FC por picos (lpm)", (a) => fmt(a.hrPeaks)],
    ["FC por espectro (lpm)", (a) => fmt(a.hrSpectrum)],
    ["SDNN (ms)", (a) => fmt(a.hrvAnnotated?.sdnn)],
    ["RMSSD (ms)", (a) => fmt(a.hrvAnnotated?.rmssd)],
    ["LF (ms²)", (a) => fmt(a.hrvAnnotated?.lf)],
    ["HF (ms²)", (a) => fmt(a.hrvAnnotated?.hf)],
    ["LF/HF anotado", (a) => fmt(a.hrvAnnotated?.lfHf, 2)],
    ["LF/HF detector", (a) => fmt(a.hrvDetected?.lfHf, 2)],
  ];
  const head = table.createTHead().insertRow();
  head.insertCell().textContent = "";
  for (const name of names) {
    const th = document.createElement("th");
    th.textContent = name;
    if (name === activeName) th.className = "active";
    head.appendChild(th);
  }
  const body = table.createTBody();
  for (const [label, fn] of rows) {
    const tr = body.insertRow();
    tr.insertCell().textContent = label;
    for (const name of names) tr.insertCell().textContent = fn(analyses[name]);
  }
  return table;
}

export function createDiagnosisScene() {
  const object3d = createBaseScene({ fog: false });
  const group = new THREE.Group();
  group.position.x = CONTENT_OFFSET_X;
  object3d.add(group);

  let ctx = null;
  let params = null;
  let tachogram = null;

  function disposeTachogram() {
    if (!tachogram) return;
    group.remove(tachogram);
    tachogram.traverse((o) => {
      if (o.isLine2) {
        disposeFatLine(o);
      } else {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
    tachogram = null;
  }

  function buildTachogram(a) {
    disposeTachogram();
    tachogram = new THREE.Group();
    const duration = a.peaks[a.peaks.length - 1] / a.fs;
    const toX = (t) => (t / duration - 0.5) * WIDTH;
    const toY = (rr) => (Math.min(Math.max(rr, 0.3), 1.6) - REF_RR) * Y_SCALE + 1; // recorta pausas largas

    // RR bruto del detector (tenue) y NN aceptado por el filtro de +-20% (brillante).
    const rawCount = Math.max(a.peaks.length - 1, 0);
    const raw = makeFatLine(Math.max(rawCount, 2), PALETTE.gray, { width: 2.5, opacity: 0.7 });
    updateFatLine(
      raw,
      (out) => {
        for (let i = 1; i < a.peaks.length; i++) {
          const o = (i - 1) * 3;
          out[o] = toX(a.peaks[i] / a.fs);
          out[o + 1] = toY((a.peaks[i] - a.peaks[i - 1]) / a.fs);
          out[o + 2] = 0;
        }
      },
      rawCount,
    );
    tachogram.add(raw);

    // Puntos NN: esferas (los Points de 1 px de mundo se perdian a esta distancia).
    const nnCount = a.nnDetected.times.length;
    const dots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.075, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.spectrum).multiplyScalar(1.1) }),
      Math.max(nnCount, 1),
    );
    dots.count = nnCount;
    dots.frustumCulled = false;
    const m = new THREE.Matrix4();
    for (let i = 0; i < nnCount; i++) {
      m.makeTranslation(toX(a.nnDetected.times[i]), toY(a.nnDetected.intervals[i]), 0.05);
      dots.setMatrixAt(i, m);
    }
    dots.instanceMatrix.needsUpdate = true;
    tachogram.add(dots);

    const ref = makeFatLine(2, PALETTE.yellow, { width: 2, opacity: 0.9, dashed: true, dashSize: 0.15, gapSize: 0.1 });
    updateFatLine(ref, [-WIDTH / 2, toY(REF_RR), -0.05, WIDTH / 2, toY(REF_RR), -0.05]);
    ref.computeLineDistances();
    tachogram.add(ref);
    group.add(tachogram);
  }

  function render() {
    if (!ctx || !params || !params.analyses) return;
    ctx.controlsEl.replaceChildren(buildTable(params.analyses, params.record.name));
    const a = params.analyses[params.record.name];
    const dropped = a.nnDetected.intervals.length;
    ctx.statsEl.textContent =
      `Registro ${a.name}: ${a.description}\n` +
      `Latidos detectados: ${a.peaks.length} · FN: ${a.detector.fn} · FP: ${a.detector.fp}\n` +
      `Intervalos NN aceptados del detector: ${dropped} de ${a.peaks.length - 1}\n` +
      `Línea punteada: RR = ${REF_RR} s (75 lpm).
` +
      `LF/HF del 208: 3.57 con latidos normales anotados, 0.81 con los del detector; los latidos extra cambian la conclusión.`;
  }

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    render();
  }

  function exit() {
    ctx = null;
  }

  function setParams(next) {
    params = next;
    if (!params.analyses) return;
    buildTachogram(params.analyses[params.record.name]);
    render();
  }

  return {
    id: "diagnosis",
    title: "Escena 5 · El diagnóstico",
    text:
      "Con la señal limpia se mide el corazón: cuántas veces late por minuto y qué tan regular es. Cada punto del dibujo es el tiempo entre dos latidos. En el registro 100 casi no cambia; en el 208, que tiene latidos extra, los cambios son grandes. Son números para interpretar, no un diagnóstico automático.",
    object3d,
    hotspots: [
    { concept: "rr", position: [8.8, 2.4, 0] },
    { concept: "hrv", position: [8.8, 3.6, 0] },
    { concept: "lfhf", position: [8.8, -1.6, 0] },
    { concept: "fc", position: [8.8, 0.8, 0] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: () => {},
    setParams,
    getStats: () => null,
  };
}
