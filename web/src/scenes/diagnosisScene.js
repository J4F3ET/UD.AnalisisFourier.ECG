import * as THREE from "three";

const CAMERA_POSE = { position: [2.5, 2.5, 17], target: [2.5, 1, 0] };
const WIDTH = 12;
const CONTENT_OFFSET_X = 2.5;
const REF_RR = 0.8; // s, centro vertical del tacograma
const Y_SCALE = 5;

function createBaseScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090f);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const grid = new THREE.GridHelper(12, 24, 0x2a3350, 0x161b2b);
  grid.position.y = -2;
  scene.add(grid);
  return scene;
}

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
  const object3d = createBaseScene();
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
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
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
    const raw = [];
    for (let i = 1; i < a.peaks.length; i++) {
      raw.push(new THREE.Vector3(toX(a.peaks[i] / a.fs), toY((a.peaks[i] - a.peaks[i - 1]) / a.fs), 0));
    }
    tachogram.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(raw),
        new THREE.LineBasicMaterial({ color: 0x5a6275, transparent: true, opacity: 0.7 }),
      ),
    );

    const nn = a.nnDetected.times.map(
      (t, i) => new THREE.Vector3(toX(t), toY(a.nnDetected.intervals[i]), 0.05),
    );
    tachogram.add(
      new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(nn),
        new THREE.PointsMaterial({ color: 0x4dc3ff, size: 0.1 }),
      ),
    );

    const ref = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-WIDTH / 2, toY(REF_RR), -0.05),
        new THREE.Vector3(WIDTH / 2, toY(REF_RR), -0.05),
      ]),
      new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.15, gapSize: 0.1 }),
    ).computeLineDistances();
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
      `Línea punteada: RR = ${REF_RR} s (75 lpm).`;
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
      "Con la señal limpia se mide el ritmo: el detector encuentra cada pico R y de ahí salen la frecuencia cardiaca y la variabilidad (HRV), que en el espectro de los intervalos separa la banda LF (0.04–0.15 Hz) de la HF (0.15–0.4 Hz). " +
      "El tacograma muestra el intervalo entre latidos: casi plano en el registro 100 y con saltos grandes (línea gris) en el 208, que tiene extrasístoles; los puntos azules son los intervalos que el filtro acepta como normales. " +
      "Ojo: con intervalos del detector el LF/HF del 208 es 0.81, pero con solo latidos normales anotados es 3.57; los latidos ectópicos cambian la conclusión. " +
      "Son números para interpretar, no un diagnóstico automático.",
    object3d,
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update: () => {},
    setParams,
    getStats: () => null,
  };
}
