// Escena: la transformada de Fourier de una senal NO periodica.
// Dos casos: un latido real aislado del registro y el ejemplo de clase e^{-5t}u(t).
// Las funciones de calculo (computeBeatTransform, computeClassTransform,
// bandReconstruction, interpSpectrum, classComparison) son PURAS: no tocan three ni
// el DOM en su ejecucion, para poder probarlas con node.
import * as THREE from "three";
import { nextPowerOfTwo } from "../dsp/fft.js";
import { analytic, sampleFunction, transformSamples, inverseBandLimited } from "../fourierTransform.js";
import { isolateBeat, pickNormalBeat } from "../beat.js";
import { createDataStore } from "../pipeline.js";
import { createCheckpointCard } from "../math/checkpointCard.js";
import { sampledTex, transformTex, expDecayTex, expDecayResultTex, inverseBandTex } from "../math/formulas.js";
import { PALETTE, createBaseScene, makeFatLine, updateFatLine, makeLabel, disposeLabel, cssColor } from "./visualKit.js";

const CAMERA_POSE = { position: [2.5, 0, 20], target: [2.5, 0, 0] };
const CONTENT_OFFSET_X = 2.5;
const WIDTH = 12;
const CHART_H = 2.0;
const C_TOP = 3.4; // centro de la grafica 1 (f(t))
const C_MID = 0; // centro de la grafica 2 (|F|); su linea base esta abajo
const C_BOT = -3.6; // centro de la grafica 3 (senal reconstruida)
const BEAT_PAD = 4096; // relleno de la FFT del latido (resolucion ~0.55 rad/s)
const NS = 500; // puntos de la grafica de |F|
const CAP = 1600; // capacidad de las lineas temporales (la clase usa 1500)
const CLASS = { a: 5, dt: 1e-3, t1: 8, pad: 2 ** 20, n: 1500 };
const CLASS_ANALYTIC = analytic.expDecay(CLASS.a);
// Valores del profesor (formula) frente a |F| numerico de la app.
const CLASS_TABLE = [
  { w: 0, clase: 0.2 },
  { w: 0.959, clase: 0.19642 },
  { w: 4.794, clase: 0.14437 },
];

const MODES = {
  latido: {
    label: "Latido real (registro actual)",
    tlo: -0.25,
    thi: 0.45,
    wmax: 250,
    slider: { min: 5, max: 250, step: 1, value: 60 },
    ticksT: [-0.2, 0, 0.2, 0.4],
    ticksW: [0, 50, 100, 150, 200, 250],
  },
  clase: {
    label: "Ejemplo de clase: e⁻⁵ᵗ·u(t)",
    tlo: 0,
    thi: 1.5,
    wmax: 40,
    slider: { min: 1, max: 40, step: 0.5, value: 10 },
    ticksT: [0, 0.5, 1, 1.5],
    ticksW: [0, 10, 20, 30, 40],
  },
};

// ---------------------------------------------------------------------------
// Calculo puro
// ---------------------------------------------------------------------------

let classCache = null;

// e^{-5t}u(t) muestreada en [0, 8) con dt = 1e-3. f se usa para graficar (f(0) = 1);
// fT es la version para la transformada con f(0) = 0.5 (valor promedio en el salto).
export function computeClassTransform() {
  if (classCache) return classCache;
  const { a, dt, t1, pad } = CLASS;
  const { t, f } = sampleFunction(analytic.expDecay(a).f, 0, t1, dt);
  const fT = Float64Array.from(f);
  fT[0] = 0.5;
  const spec = transformSamples(fT, dt, { t0: 0, padTo: pad });
  classCache = { t, f, fT, dt, spec };
  return classCache;
}

// Latido normal aislado del registro: t (s, 0 en la onda R), f (mV) y su transformada.
export function computeBeatTransform(record) {
  const index = pickNormalBeat(record);
  const beat = isolateBeat(record, index);
  const spec = transformSamples(beat.f, beat.dt, { t0: beat.t0, padTo: BEAT_PAD });
  return { index, fs: record.fs, rSample: beat.rSample, t: beat.t, f: beat.f, fT: beat.f, dt: beat.dt, spec };
}

// Senal reconstruida solo con |w| <= omegaMax. Se rellena con ceros (4x) para evitar
// que la IFFT envuelva el latido sobre si mismo; devuelve N muestras.
export function bandReconstruction(fT, dt, omegaMax) {
  const N = fT.length;
  const padded = new Float64Array(nextPowerOfTwo(4 * N));
  padded.set(fT);
  return inverseBandLimited(padded, dt, omegaMax).slice(0, N);
}

// |F| (parte real e imaginaria y modulo) interpolado linealmente entre bins.
export function interpSpectrum(spec, w) {
  const h = spec.omega[1] - spec.omega[0];
  const last = spec.omega.length - 1;
  const k = Math.min(Math.max(Math.floor(w / h), 0), last - 1);
  const a = w / h - k;
  const re = spec.re[k] * (1 - a) + spec.re[k + 1] * a;
  const im = spec.im[k] * (1 - a) + spec.im[k + 1] * a;
  return { re, im, mag: Math.hypot(re, im) };
}

// Tabla clase vs app: formula del profesor frente al |F| numerico de la app.
export function classComparison() {
  const { spec } = computeClassTransform();
  return CLASS_TABLE.map(({ w, clase }) => ({ w, clase, app: interpSpectrum(spec, w).mag }));
}

// ---------------------------------------------------------------------------
// Textos de la ficha de checkpoints
// ---------------------------------------------------------------------------

const SENAL_TEXT =
  "No periódica: ocurre una sola vez y no se repite. Por eso no usamos la serie (que necesita un periodo T) sino la transformada.";

function cardValues(mode, w) {
  const comoSale = {
    tex: inverseBandTex(w),
    text: "Si solo devolvemos las frecuencias hasta ω_max, la señal sale más suave: mueve el deslizador.",
  };
  if (mode === "clase") {
    return {
      senal: { text: SENAL_TEXT },
      funcion: { tex: expDecayTex(5), text: "La función del ejercicio de clase: arranca en 1 y se apaga." },
      paraQue: { text: "Comprobar que el cálculo de la app da lo mismo que la fórmula del profesor." },
      queHacemos: { tex: [transformTex(), expDecayResultTex(5)] },
      comoSale,
    };
  }
  return {
    senal: { text: SENAL_TEXT },
    funcion: {
      text: "Un latido real del registro, medido 360 veces por segundo; fuera del latido vale 0.",
      tex: [sampledTex(360), String.raw`f(t)=0\ \text{ fuera de } -0.25\le t\le 0.45\ \text{s}`],
    },
    paraQue: {
      text: "Ver qué frecuencias forman un solo latido. Así sabemos qué banda conservar al filtrar (el QRS vive entre ~30 y ~110 rad/s, es decir 5–17 Hz).",
    },
    queHacemos: {
      tex: [transformTex(), "F(\\omega)\\approx\\Delta t\\sum_{k} f(t_k)\\,e^{-i\\omega t_k}\\quad(\\text{FFT})"],
      text: "La app calcula esa integral sumando las muestras (segunda fórmula):",
    },
    comoSale,
  };
}

// ---------------------------------------------------------------------------
// Escena
// ---------------------------------------------------------------------------

const xT = (t, cfg) => ((t - cfg.tlo) / (cfg.thi - cfg.tlo) - 0.5) * WIDTH;
const xW = (w, cfg) => (w / cfg.wmax - 0.5) * WIDTH;
const fmtHz = (w) => String(Math.round((w / (2 * Math.PI)) * 10) / 10);

function maxAbs(arr, n) {
  let m = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(arr[i]));
  return m;
}

function drawTime(line, t, v, n, cy, s, cfg) {
  updateFatLine(
    line,
    (out) => {
      for (let i = 0; i < n; i++) {
        out[i * 3] = xT(t[i], cfg);
        out[i * 3 + 1] = cy + v[i] * s;
        out[i * 3 + 2] = 0;
      }
    },
    n,
  );
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeLabel(child);
  }
}

function placeHeader(sprite, text, x, y) {
  sprite.setText(text);
  sprite.position.set(x + sprite.scale.x / 2, y, 0.05);
}

function buildNodes(onMode, onSlider) {
  const modeWrap = document.createElement("div");
  modeWrap.className = "control";
  const modeCaption = document.createElement("span");
  modeCaption.textContent = "Señal";
  const modeEl = document.createElement("select");
  for (const [key, cfg] of Object.entries(MODES)) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = cfg.label;
    modeEl.appendChild(opt);
  }
  modeEl.addEventListener("change", () => onMode(modeEl.value));
  modeWrap.append(modeCaption, modeEl);

  const sliderWrap = document.createElement("div");
  sliderWrap.className = "control";
  const sliderCaption = document.createElement("span");
  sliderCaption.textContent = "Frecuencia máxima ω_max (rad/s)";
  const sliderEl = document.createElement("input");
  sliderEl.type = "range";
  const valueEl = document.createElement("span");
  valueEl.className = "control-value";
  sliderEl.addEventListener("input", () => onSlider(Number(sliderEl.value)));
  sliderWrap.append(sliderCaption, sliderEl, valueEl);

  const legendHost = document.createElement("div");
  const tableHost = document.createElement("div");
  return { modeEl, sliderEl, valueEl, modeWrap, sliderWrap, legendHost, tableHost };
}

export function createTransformScene() {
  const object3d = createBaseScene({ grid: false, fog: false });
  const group = new THREE.Group();
  group.position.x = CONTENT_OFFSET_X;
  object3d.add(group);

  // Lineas base de las tres graficas.
  const axisT = makeFatLine(2, PALETTE.gray, { width: 1.5, opacity: 0.4 });
  const axisMid = makeFatLine(2, PALETTE.gray, { width: 1.5, opacity: 0.4 });
  const axisBot = makeFatLine(2, PALETTE.gray, { width: 1.5, opacity: 0.4 });
  updateFatLine(axisT, [-WIDTH / 2, C_TOP, 0, WIDTH / 2, C_TOP, 0]);
  updateFatLine(axisMid, [-WIDTH / 2, C_MID - CHART_H / 2, 0, WIDTH / 2, C_MID - CHART_H / 2, 0]);
  updateFatLine(axisBot, [-WIDTH / 2, C_BOT, 0, WIDTH / 2, C_BOT, 0]);
  group.add(axisT, axisMid, axisBot);

  // Grafica 1: f(t) original.
  const origT = makeFatLine(CAP, PALETTE.spectrum, { width: 3, glow: 1.3 });
  // Grafica 2: |F(omega)| del latido, o curva analitica y puntos numericos en la clase.
  const specLine = makeFatLine(NS, PALETTE.spectrum, { width: 3, glow: 1.3 });
  const anaLine = makeFatLine(NS, PALETTE.yellow, { width: 3, glow: 1.2 });
  const numGeom = new THREE.BufferGeometry();
  numGeom.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3));
  const numPts = new THREE.Points(
    numGeom,
    new THREE.PointsMaterial({ color: PALETTE.signal, size: 7, sizeAttenuation: false }),
  );
  // Grafica 3: original tenue y reconstruccion con |w| <= omegaMax.
  const refLine = makeFatLine(CAP, PALETTE.gray, { width: 2.5, opacity: 0.5 });
  const reconLine = makeFatLine(CAP, PALETTE.signal, { width: 3, glow: 1.5 });
  reconLine.position.z = 0.05;
  group.add(origT, specLine, anaLine, numPts, refLine, reconLine);

  // Marca vertical en la grafica 2: el omega_max del deslizador.
  const cursor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.03, CHART_H),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  );
  cursor.position.z = -0.1;
  group.add(cursor);

  // Etiquetas de cabecera y de ejes.
  const header1 = makeLabel("", { alto: 0.48, color: 0xc9d1e3, pill: true });
  const header2 = makeLabel("", { alto: 0.48, color: 0xc9d1e3, pill: true });
  const header3 = makeLabel("", { alto: 0.48, color: 0xc9d1e3, pill: true });
  const ticksT = new THREE.Group();
  const ticksW = new THREE.Group();
  const ticksHz = new THREE.Group();
  group.add(header1, header2, header3, ticksT, ticksW, ticksHz);

  // Estado.
  let ctx = null;
  let mode = "latido";
  const omegaByMode = { latido: MODES.latido.slider.value, clase: MODES.clase.slider.value };
  let beat = null; // { index, fs, name, t, f, fT, dt, spec }
  let beatName = null;
  let pendingName = null;
  let beatToken = 0;
  const store = createDataStore(import.meta.env.BASE_URL);

  const card = createCheckpointCard(cardValues(mode, omegaByMode[mode]));

  function refreshCard() {
    const values = cardValues(mode, omegaByMode[mode]);
    for (const key of Object.keys(values)) card.update(key, values[key]);
  }

  function currentModel() {
    if (mode === "latido") {
      if (!beat) return null;
      return { cfg: MODES.latido, t: beat.t, f: beat.f, fT: beat.fT, dt: beat.dt, spec: beat.spec, n: beat.t.length };
    }
    const c = computeClassTransform();
    const n = CLASS.n;
    return { cfg: MODES.clase, t: c.t, f: c.f, fT: c.fT, dt: c.dt, spec: c.spec, n };
  }

  function buildTicksAndHeaders() {
    const cfg = MODES[mode];
    const isBeat = mode === "latido";
    const top = C_TOP + CHART_H / 2 + 0.42;
    const mid = C_MID + CHART_H / 2 + 0.42;
    const bot = C_BOT + CHART_H / 2 + 0.42;
    placeHeader(header1, isBeat ? "f(t): un latido del ECG (mV)" : "f(t) = e⁻⁵ᵗ·u(t)", -WIDTH / 2, top);
    placeHeader(header2, "|F(ω)|: peso de cada frecuencia (ω en rad/s)", -WIDTH / 2, mid);
    placeHeader(header3, "f(t) con |ω| ≤ ω_max (rojo) y original (gris)", -WIDTH / 2, bot);

    clearGroup(ticksT);
    clearGroup(ticksW);
    clearGroup(ticksHz);
    for (const tv of cfg.ticksT) {
      const text = isBeat && tv === 0 ? "0 (pico R)" : `${tv} s`;
      const s = makeLabel(text, { alto: 0.32, color: 0x9aa3b8 });
      s.position.set(xT(tv, cfg), C_TOP - 1.2, 0.05);
      ticksT.add(s);
    }
    for (const wv of cfg.ticksW) {
      const s = makeLabel(`${wv}`, { alto: 0.32, color: 0x9aa3b8 });
      s.position.set(xW(wv, cfg), C_MID - CHART_H / 2 - 0.22, 0.05);
      ticksW.add(s);
      const hz = makeLabel(`${fmtHz(wv)} Hz`, { alto: 0.28, color: 0x7f889e });
      hz.position.set(xW(wv, cfg), C_MID - CHART_H / 2 - 0.5, 0.05);
      ticksHz.add(hz);
    }
  }

  function buildLegendAndTable() {
    const legend = document.createElement("div");
    legend.className = "legend";
    const items =
      mode === "latido"
        ? [
            [PALETTE.spectrum, "f(t) original y |F(ω)|"],
            [PALETTE.signal, "Solo |ω| ≤ ω_max"],
            [PALETTE.gray, "Referencia (original)"],
          ]
        : [
            [PALETTE.yellow, "Fórmula: 1/√(25+ω²)"],
            [PALETTE.signal, "Numérico de la app (puntos)"],
          ];
    for (const [color, text] of items) {
      const item = document.createElement("div");
      item.className = "legend-item";
      const sw = document.createElement("span");
      sw.className = "legend-swatch";
      sw.style.backgroundColor = cssColor(color);
      const label = document.createElement("span");
      label.textContent = text;
      item.append(sw, label);
      legend.appendChild(item);
    }
    nodes.legendHost.replaceChildren(legend);

    nodes.tableHost.replaceChildren();
    if (mode === "clase") {
      const caption = document.createElement("div");
      caption.className = "control";
      const cap = document.createElement("span");
      cap.textContent = "Clase vs app: |F(ω)|";
      caption.appendChild(cap);
      const table = document.createElement("table");
      table.className = "diag-table";
      const head = table.createTHead().insertRow();
      for (const h of ["ω (rad/s)", "Clase", "App"]) {
        const th = document.createElement("th");
        th.textContent = h;
        head.appendChild(th);
      }
      const body = table.createTBody();
      for (const row of classComparison()) {
        const tr = body.insertRow();
        tr.insertCell().textContent = row.w.toFixed(3);
        tr.insertCell().textContent = row.clase.toFixed(5);
        tr.insertCell().textContent = row.app.toFixed(5);
      }
      nodes.tableHost.append(caption, table);
    }
  }

  function redraw() {
    const m = currentModel();
    const lines = [origT, specLine, anaLine, numPts, refLine, reconLine];
    if (!m) {
      for (const obj of lines) obj.visible = false;
      cursor.visible = false;
      if (ctx) ctx.statsEl.textContent = "Cargando el latido del registro…";
      return;
    }
    const cfg = m.cfg;
    const w = omegaByMode[mode];
    const { n, t, f, dt } = m;
    const isBeat = mode === "latido";

    // Grafica 1 y grafica 3 comparten escala vertical.
    const amp = maxAbs(f, n);
    const s = amp > 0 ? (0.9 * CHART_H) / 2 / amp : 1;
    origT.visible = true;
    drawTime(origT, t, f, n, C_TOP, s, cfg);

    const rec = bandReconstruction(m.fT, dt, w).subarray(0, n);
    refLine.visible = true;
    reconLine.visible = true;
    drawTime(refLine, t, f, n, C_BOT, s, cfg);
    drawTime(reconLine, t, rec, n, C_BOT, s, cfg);

    // Grafica 2: |F| en [0, wmax] con NS puntos.
    const ws = new Float64Array(NS);
    const numeric = new Float64Array(NS);
    const analyticVals = new Float64Array(NS);
    let yMax = 1e-12;
    for (let i = 0; i < NS; i++) {
      ws[i] = (i * cfg.wmax) / (NS - 1);
      numeric[i] = interpSpectrum(m.spec, ws[i]).mag;
      analyticVals[i] = isBeat ? 0 : CLASS_ANALYTIC.F(ws[i]).mag;
      yMax = Math.max(yMax, numeric[i], analyticVals[i]);
    }
    const s2 = (0.92 * CHART_H) / yMax;
    const yBase = C_MID - CHART_H / 2;
    const drawSpec = (line, vals) =>
      updateFatLine(
        line,
        (out) => {
          for (let i = 0; i < NS; i++) {
            out[i * 3] = xW(ws[i], cfg);
            out[i * 3 + 1] = yBase + vals[i] * s2;
            out[i * 3 + 2] = 0;
          }
        },
        NS,
      );
    if (isBeat) {
      specLine.visible = true;
      anaLine.visible = false;
      numPts.visible = false;
      drawSpec(specLine, numeric);
    } else {
      specLine.visible = false;
      anaLine.visible = true;
      numPts.visible = true;
      drawSpec(anaLine, analyticVals);
      const pos = numGeom.attributes.position;
      for (let i = 0; i < NS; i++) {
        pos.array[i * 3] = xW(ws[i], cfg);
        pos.array[i * 3 + 1] = yBase + numeric[i] * s2;
        pos.array[i * 3 + 2] = 0.02;
      }
      pos.needsUpdate = true;
    }
    cursor.visible = true;
    cursor.position.x = xW(w, cfg);

    if (ctx) {
      ctx.statsEl.textContent = isBeat
        ? `Latido ${beat.index} del registro ${beat.name} (${n} muestras a ${beat.fs} Hz, 0.70 s).\n` +
          `ω_max = ${w} rad/s (f = ${fmtHz(w)} Hz). Solo se conservan las frecuencias hasta ese valor.`
        : `Ejemplo de clase. ω_max = ${w} rad/s (f = ${fmtHz(w)} Hz).\n` +
          "La tabla compara el valor de la fórmula del profesor con el de la app.";
    }
  }

  function applyMode() {
    const cfg = MODES[mode];
    const w = omegaByMode[mode];
    nodes.modeEl.value = mode;
    nodes.sliderEl.min = String(cfg.slider.min);
    nodes.sliderEl.max = String(cfg.slider.max);
    nodes.sliderEl.step = String(cfg.slider.step);
    nodes.sliderEl.value = String(w);
    nodes.valueEl.textContent = String(w);
    buildTicksAndHeaders();
    refreshCard();
    buildLegendAndTable();
    redraw();
  }

  function onMode(next) {
    if (!MODES[next]) return;
    mode = next;
    applyMode();
  }

  function onSlider(value) {
    omegaByMode[mode] = value;
    nodes.valueEl.textContent = String(value);
    card.update("comoSale", cardValues(mode, value).comoSale);
    redraw();
  }

  const nodes = buildNodes(onMode, onSlider);

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren(
      card.el,
      nodes.modeWrap,
      nodes.sliderWrap,
      nodes.legendHost,
      nodes.tableHost,
    );
    applyMode();
  }

  function exit() {
    ctx = null;
  }

  // Un registro nuevo recalcula el latido; el mismo registro no vuelve a calcular.
  function setParams(next) {
    const name = next.record.name;
    if (name === beatName) {
      // Volver al registro ya cargado: invalida una carga pendiente (A→B→A) para que B no llegue tarde.
      if (pendingName !== null) {
        pendingName = null;
        beatToken++;
        redraw();
      }
      return;
    }
    if (name === pendingName) return;
    pendingName = name;
    const token = ++beatToken;
    store
      .loadRecord(name)
      .then((record) => {
        if (token !== beatToken) return;
        beat = { ...computeBeatTransform(record), name };
        beatName = name;
        pendingName = null;
        redraw();
      })
      .catch((err) => {
        if (token !== beatToken) return;
        pendingName = null;
        if (ctx) ctx.statsEl.textContent = err.message;
      });
  }

  return {
    id: "transform",
    title: "La transformada: una señal no periódica",
    text:
      "Un latido aislado no se repite, así que la serie de Fourier (que necesita un periodo T) no sirve aquí. La transformada F(ω) dice cuánto pesa cada frecuencia de ese latido. Abajo se ve cómo vuelve la señal al aplicar la transformada inversa, usando solo las frecuencias hasta ω_max.",
    object3d,
    hotspots: [
      { concept: "senal-no-periodica", position: [9.2, 3.4, 0] },
      { concept: "transformada", position: [9.2, 0, 0] },
      { concept: "transformada-inversa", position: [9.2, -3.6, 0] },
    ],
    cameraPose: CAMERA_POSE,
    mobileShift: 0.1, // en celular: recentra lo que en escritorio queda a la derecha del panel
    enter,
    exit,
    update() {},
    setParams,
    getStats: () => ({ mode, omegaMax: omegaByMode[mode], beatIndex: beat ? beat.index : null }),
  };
}
