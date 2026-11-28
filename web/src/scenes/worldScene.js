// Escena 0: un unico plano gigante con todo el recorrido del latido desplegado en
// estaciones (serpentina). La camara vuela entre estaciones o se mueve libre.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { trigCoefficients, reconstruct } from "../fourierCoefficients.js";
import {
  PALETTE,
  makeLabel,
  makeFatLine,
  updateFatLine,
  makeFatSegments,
  updateFatSegments,
  barGradient,
} from "./visualKit.js";
import { createHeartInstance } from "./heartModel.js";

const N = 1024; // muestras de la ventana mostrada (potencia de 2: ~2.8 s a 360 Hz)
const W = 8; // ancho de cada grafica
const Y_SCALE = 1.8;
const Y_BASE = 2.3;
const ADC_RANGE_MV = 10; // rango del conversor de MIT-BIH (11 bits sobre 10 mV)
const MAX_HZ = 100;
const SPEC_BARS = 284; // barras de espectro hasta ~100 Hz (resolucion fs/N)
const PULSE_DECAY = 6;

const OVERVIEW = { position: [6, 46, 27], target: [6, 0, -9] };

const STATIONS = [
  { id: "heart", n: 1, name: "Corazón", x: 0, z: 0 },
  { id: "sampling", n: 2, name: "Muestreo: digitalizar el tiempo", x: 16, z: 0 },
  { id: "quant", n: 3, name: "Cuantización: digitalizar la altura", x: 32, z: 0 },
  { id: "fourier", n: 4, name: "Fourier: sumar armónicos", x: 32, z: -16 },
  { id: "spectrum", n: 5, name: "Espectro: qué frecuencias hay", x: 16, z: -16 },
  { id: "beats", n: 6, name: "Latidos y frecuencia cardiaca", x: 0, z: -16 },
];

function stationPose(st) {
  return { position: [st.x - 3, 9, st.z + 19], target: [st.x - 3, 1.8, st.z] };
}

// Texto flotante: alto = alto del sprite en unidades de escena (el texto ocupa ~44 %).
function makeText(text, { alto, color }) {
  return makeLabel(text, { alto, color, bold: true, renderOrder: 5 });
}

function makeLine(color, opacity = 1, width = 2.5) {
  return makeFatLine(N, color, { width, opacity });
}

// Los puntos llevan el color en HDR (x1.4) para que el bloom los haga destacar un poco.
function makeDots(color, radius = 0.06) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(radius, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4) }),
    N,
  );
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

// Borde luminoso de cada plataforma: rectangulo redondeado cerrado a ras de la cara superior.
function roundedRectLoop(halfW, halfD, radius, y) {
  const pts = [];
  const corners = [
    [halfW - radius, halfD - radius, 0],
    [-(halfW - radius), halfD - radius, Math.PI / 2],
    [-(halfW - radius), -(halfD - radius), Math.PI],
    [halfW - radius, -(halfD - radius), (3 * Math.PI) / 2],
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * (Math.PI / 2);
      pts.push(cx + radius * Math.cos(a), y, cz - radius * Math.sin(a));
    }
  }
  pts.push(pts[0], pts[1], pts[2]);
  return pts;
}

const ACCENTS = {
  heart: PALETTE.signal,
  sampling: PALETTE.yellow,
  quant: PALETTE.green,
  fourier: PALETTE.violet,
  spectrum: PALETTE.spectrum,
  beats: PALETTE.orange,
};

const xAt = (i, len = N) => (i / (len - 1) - 0.5) * W;

export function createWorldScene() {
  const object3d = new THREE.Scene();
  object3d.background = new THREE.Color(0x05070c);
  object3d.fog = new THREE.Fog(0x05070c, 60, 140);
  object3d.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(10, 30, 20);
  object3d.add(sun);

  // Plano gigante.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 60),
    new THREE.MeshBasicMaterial({ color: 0x0a0f1a }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(16, -0.05, -8);
  object3d.add(ground);
  const grid = new THREE.GridHelper(90, 90, 0x1f2840, 0x121829);
  grid.position.set(16, 0, -8);
  object3d.add(grid);

  // Estaciones: base, titulo flotante y contenedor local.
  const local = {};
  for (const st of STATIONS) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    object3d.add(g);
    local[st.id] = g;

    const pad = new THREE.Mesh(
      new RoundedBoxGeometry(11, 0.15, 7, 3, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1a2238, transparent: true, opacity: 0.85 }),
    );
    pad.position.set(0, 0.05, 0);
    g.add(pad);

    const rim = makeFatLine(37, ACCENTS[st.id], { width: 2.5, opacity: 0.9, glow: 1.6 });
    updateFatLine(rim, roundedRectLoop(5.4, 3.4, 0.5, 0.14));
    g.add(rim);

    const title = makeText(`${st.n} · ${st.name}`, { alto: 1.15, color: "#ffd166" });
    title.position.set(0, 5.6, 0);
    g.add(title);
  }

  // Camino que une las estaciones y un pulso que viaja por el.
  const waypoints = STATIONS.map((st) => new THREE.Vector3(st.x, 0.2, st.z + 4.2));
  const pathPts = [];
  for (let i = 0; i < waypoints.length; i++) pathPts.push(waypoints[i]);
  const path = new THREE.CatmullRomCurve3(pathPts, false, "catmullrom", 0.1);
  const pathFlat = path.getPoints(200).flatMap((v) => [v.x, v.y, v.z]);
  const pathBase = makeFatLine(201, PALETTE.yellow, { width: 3, opacity: 0.3 });
  updateFatLine(pathBase, pathFlat);
  object3d.add(pathBase);
  // Flujo: guiones brillantes que avanzan por el camino (dashOffset animado en update).
  const pathFlow = makeFatLine(201, PALETTE.yellow, {
    width: 3.5,
    glow: 2,
    dashed: true,
    dashSize: 1.2,
    gapSize: 3.2,
  });
  updateFatLine(pathFlow, pathFlat);
  pathFlow.computeLineDistances();
  object3d.add(pathFlow);
  const traveler = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.signal).multiplyScalar(2.2) }),
  );
  object3d.add(traveler);

  // --- Estacion 1: corazon con pulso -----------------------------------------
  const heart = new THREE.Group();
  heart.position.set(0, 2.2, 0);
  heart.scale.setScalar(0.9);
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x4a0a18 });
  const lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 14), heartMat);
  lobeL.position.set(-0.35, 0.3, 0);
  const lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 14), heartMat);
  lobeR.position.set(0.35, 0.3, 0);
  const apex = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 20), heartMat);
  apex.rotation.z = Math.PI;
  apex.position.set(0, -0.45, 0);
  heart.add(lobeL, lobeR, apex);
  local.heart.add(heart);

  // Corazon anatomico (glTF compartido con la Escena 1): reemplaza a las primitivas al cargar.
  let heartModel = null;
  const heartHolder = new THREE.Group();
  heartHolder.position.set(0, 2.2, 0);
  heartHolder.scale.setScalar(1.0);
  createHeartInstance()
    .then((instance) => {
      heartModel = instance;
      heartHolder.add(instance.object);
      local.heart.remove(heart);
      local.heart.add(heartHolder);
    })
    .catch((err) => {
      console.warn("No se pudo cargar models/heart.glb; la Escena 0 usa el corazon de primitivas.", err);
    });
  for (const [px, py] of [[-1.9, 3.3], [1.9, 3.3], [1.4, 0.7], [-1.4, 0.7]]) {
    const e = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x4dc3ff, emissive: 0x4dc3ff, emissiveIntensity: 0.4 }),
    );
    e.rotation.x = Math.PI / 2;
    e.position.set(px, py, 0.5);
    local.heart.add(e);
  }
  const heartNote = makeText("El corazón late: voltaje continuo", { alto: 0.8, color: "#8b93a7" });
  heartNote.position.set(0, 4.5, 0);
  local.heart.add(heartNote);

  // --- Estacion 2: muestreo --------------------------------------------------
  const analogLine = makeLine(PALETTE.gray, 0.9);
  analogLine.position.y = 0.1;
  local.sampling.add(analogLine);
  const sampledDots = makeDots(PALETTE.yellow);
  local.sampling.add(sampledDots);
  const samplingStems = makeFatSegments(N, PALETTE.yellow, { width: 1.5, opacity: 0.45 });
  local.sampling.add(samplingStems);
  const rebuiltLine = makeLine(PALETTE.orange, 1, 3);
  rebuiltLine.position.z = 0.05;
  local.sampling.add(rebuiltLine);
  const samplingNote = makeText("", { alto: 0.6, color: "#ffd166" });
  samplingNote.position.set(0, 0.8, 3.6);
  local.sampling.add(samplingNote);

  // --- Estacion 3: cuantizacion ---------------------------------------------
  const quantLevels = makeFatSegments(200, PALETTE.spectrum, { width: 1.5, opacity: 0.25 });
  local.quant.add(quantLevels);
  const quantGhost = makeDots(PALETTE.gray, 0.05);
  local.quant.add(quantGhost);
  const quantDots = makeDots(PALETTE.green, 0.07);
  local.quant.add(quantDots);
  const quantErr = makeFatSegments(N, PALETTE.signal, { width: 2, opacity: 0.7 });
  local.quant.add(quantErr);
  const quantNote = makeText("", { alto: 0.6, color: "#7bd88f" });
  quantNote.position.set(0, 0.8, 3.6);
  local.quant.add(quantNote);

  // --- Estacion 4: Fourier ---------------------------------------------------
  const fourOrig = makeLine(PALETTE.gray, 0.8);
  const fourRecon = makeFatLine(N, PALETTE.signal, { width: 3, glow: 1.5 });
  fourRecon.position.z = 0.05;
  local.fourier.add(fourOrig, fourRecon);
  const fourierNote = makeText("", { alto: 0.6, color: "#ff4d6d" });
  fourierNote.position.set(0, 0.8, 3.6);
  local.fourier.add(fourierNote);

  // --- Estacion 5: espectro --------------------------------------------------
  const bars = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    SPEC_BARS,
  );
  bars.frustumCulled = false;
  local.spectrum.add(bars);
  const mark60 = makeFatLine(2, PALETTE.yellow, { width: 2, dashed: true, dashSize: 0.15, gapSize: 0.1 });
  updateFatLine(mark60, [0, 0.2, 0, 0, 4.2, 0]);
  mark60.computeLineDistances();
  mark60.position.x = (60 / MAX_HZ - 0.5) * W;
  local.spectrum.add(mark60);
  const mark60Text = makeText("60 Hz (red eléctrica)", { alto: 0.45, color: "#ffd166" });
  mark60Text.position.set(mark60.position.x, 4.6, 0);
  local.spectrum.add(mark60Text);
  const axisText = makeText("0 Hz  →  100 Hz", { alto: 0.45, color: "#8b93a7" });
  axisText.position.set(0, 0.8, 3.6);
  local.spectrum.add(axisText);

  // --- Estacion 6: latidos y FC ----------------------------------------------
  const beatLine = makeFatLine(N, PALETTE.signal, { width: 3, glow: 1.5 });
  local.beats.add(beatLine);
  const peakMarks = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.14, 0.4, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.yellow).multiplyScalar(1.4) }),
    64,
  );
  peakMarks.count = 0;
  peakMarks.frustumCulled = false;
  local.beats.add(peakMarks);
  const fcText = makeText("", { alto: 0.7, color: "#e6e9f2" });
  fcText.position.set(0, 0.9, 3.6);
  local.beats.add(fcText);

  // --- Estado ---------------------------------------------------------------
  const state = { fs: 60, bits: 5, harmonics: 12 };
  let params = null;
  let analysis = null;
  let win = null;
  let recFs = 360;
  let coefs = null;
  let ctx = null;
  let flight = null;
  let clock = 0;
  let nextPeak = 0;
  let pulse = 0;
  let travel = 0;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const mean = () => {
    let s = 0;
    for (let i = 0; i < N; i++) s += win[i];
    return s / N;
  };
  let mu = 0;
  const yOf = (v) => (v - mu) * Y_SCALE + Y_BASE;

  function setLine(line, values, count = values.length, yFn = yOf) {
    updateFatLine(
      line,
      (out) => {
        for (let i = 0; i < count; i++) {
          out[i * 3] = xAt(i);
          out[i * 3 + 1] = yFn(values[i]);
          out[i * 3 + 2] = 0;
        }
      },
      count,
    );
  }

  function sampleIndices() {
    const idx = [];
    const step = recFs / state.fs;
    for (let j = 0; ; j++) {
      const i = Math.round(j * step);
      if (i >= N) break;
      idx.push(i);
    }
    return idx;
  }

  function setDots(mesh, idx, values) {
    for (let j = 0; j < idx.length; j++) {
      dummy.position.set(xAt(idx[j]), yOf(values[j]), 0.03);
      dummy.updateMatrix();
      mesh.setMatrixAt(j, dummy.matrix);
    }
    mesh.count = idx.length;
    mesh.instanceMatrix.needsUpdate = true;
  }

  const setSegments = updateFatSegments;

  function redrawSampling() {
    if (!win) return;
    const idx = sampleIndices();
    const vals = idx.map((i) => win[i]);

    setDots(sampledDots, idx, vals);
    setSegments(
      samplingStems,
      idx.map((i, j) => [xAt(i), yOf(mu), xAt(i), yOf(vals[j])]),
    );
    updateFatLine(
      rebuiltLine,
      (out) => {
        idx.forEach((i, j) => {
          out[j * 3] = xAt(i);
          out[j * 3 + 1] = yOf(vals[j]);
          out[j * 3 + 2] = 0;
        });
      },
      idx.length,
    );

    const nyq = state.fs / 2;
    samplingNote.setText(
      `${state.fs} muestras por segundo · una cada ${(1000 / state.fs).toFixed(1)} ms · ve hasta ${nyq} Hz`,
    );

    // Cuantizacion sobre las muestras tomadas.
    const levels = 2 ** state.bits;
    const step = ADC_RANGE_MV / levels;
    const q = vals.map((v) => Math.round(v / step) * step);
    setDots(quantGhost, idx, vals);
    setDots(quantDots, idx, q);
    setSegments(
      quantErr,
      idx.map((i, j) => [xAt(i), yOf(vals[j]), xAt(i), yOf(q[j])]),
    );

    let lo = Infinity;
    let hi = -Infinity;
    for (const v of vals) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const first = Math.floor(lo / step);
    const last = Math.ceil(hi / step);
    const lines = [];
    if (last - first <= 100) {
      for (let k = first; k <= last; k++) lines.push([-W / 2, yOf(k * step), W / 2, yOf(k * step)]);
    }
    setSegments(quantLevels, lines);

    quantNote.setText(
      `${state.bits} bits = ${levels} escalones de ${(step * 1000).toFixed(1)} µV (rango ±${ADC_RANGE_MV / 2} mV)`,
    );

    if (ctx) {
      ctx.statsEl.textContent =
        `Muestreo: ${state.fs} muestras/s → solo se ven frecuencias hasta ${nyq} Hz (regla de Nyquist).\n` +
        `Cuantización: ${state.bits} bits → ${levels} niveles, escalón de ${(step * 1000).toFixed(1)} µV.\n` +
        `Armónicos de Fourier incluidos: ${state.harmonics}.`;
    }
  }

  function redrawFourier() {
    if (!coefs) return;
    const rec = reconstruct(coefs, state.harmonics);
    setLine(fourRecon, rec);
    fourierNote.setText(
      `${state.harmonics} armónicos (hasta ${((state.harmonics * recFs) / N).toFixed(1)} Hz)`,
    );

    // Barras del espectro, resaltando los armónicos incluidos.
    let max = 1e-9;
    const amp = new Float64Array(SPEC_BARS + 1);
    for (let n = 1; n <= SPEC_BARS; n++) {
      amp[n] = Math.hypot(coefs.a[n], coefs.b[n]);
      max = Math.max(max, amp[n]);
    }
    const bw = (W / SPEC_BARS) * 0.8;
    for (let n = 1; n <= SPEC_BARS; n++) {
      const f = (n * recFs) / N;
      const h = Math.max((amp[n] / max) * 4, 0.01);
      dummy.position.set((f / MAX_HZ - 0.5) * W, h / 2 + 0.2, 0);
      dummy.scale.set(bw, h, bw * 3);
      dummy.updateMatrix();
      bars.setMatrixAt(n - 1, dummy.matrix);
      // Color por altura con brillo en las altas; los armonicos no incluidos, atenuados.
      barGradient(amp[n] / max, color, 1.2).multiplyScalar(n <= state.harmonics ? 1 : 0.25);
      bars.setColorAt(n - 1, color);
    }
    bars.instanceMatrix.needsUpdate = true;
    bars.instanceColor.needsUpdate = true;
  }

  function redrawBeats() {
    if (!analysis || !win) return;
    setLine(beatLine, win);
    let k = 0;
    for (const p of analysis.peaks) {
      if (p >= N) break;
      if (k >= 64) break;
      dummy.position.set(xAt(p), yOf(win[p]) + 0.55, 0);
      dummy.rotation.set(Math.PI, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      peakMarks.setMatrixAt(k++, dummy.matrix);
    }
    dummy.rotation.set(0, 0, 0);
    peakMarks.count = k;
    peakMarks.instanceMatrix.needsUpdate = true;
    fcText.setText(
      `${analysis.hrPeaks.toFixed(0)} latidos por minuto  =  60 ÷ ${(60 / analysis.hrPeaks).toFixed(2)} s`,
    );
  }

  function loadWindow() {
    if (!params) return;
    recFs = params.record.fs;
    const src = params.filtered;
    win = Float64Array.from(src.subarray ? src.subarray(0, N) : src.slice(0, N));
    mu = mean();
    coefs = trigCoefficients(win);
    setLine(analogLine, win);
    setLine(fourOrig, win);
    redrawSampling();
    redrawFourier();
    redrawBeats();
  }

  function flyTo(pose) {
    if (!ctx) return;
    flight = {
      t: 0,
      fromPos: ctx.camera.position.clone(),
      fromTarget: ctx.controls.target.clone(),
      toPos: new THREE.Vector3(...pose.position),
      toTarget: new THREE.Vector3(...pose.target),
    };
  }

  function slider(label, key, min, max, step, suffix, onChange) {
    const wrap = document.createElement("div");
    wrap.className = "control";
    const caption = document.createElement("span");
    caption.textContent = label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(state[key]);
    const val = document.createElement("span");
    val.className = "control-value";
    val.textContent = `${state[key]}${suffix}`;
    input.addEventListener("input", () => {
      state[key] = Number(input.value);
      val.textContent = `${state[key]}${suffix}`;
      onChange();
    });
    wrap.append(caption, input, val);
    return wrap;
  }

  function enter(newCtx) {
    ctx = newCtx;
    flight = null;
    clock = 0;
    nextPeak = 0;
    ctx.controlsEl.replaceChildren();

    const nav = document.createElement("div");
    nav.className = "concept-chips";
    const mk = (label, pose) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "concept-chip next";
      b.textContent = label;
      b.addEventListener("click", () => flyTo(pose));
      nav.appendChild(b);
    };
    mk("Vista general", OVERVIEW);
    for (const st of STATIONS) mk(`${st.n}`, stationPose(st));

    ctx.controlsEl.append(
      nav,
      slider("Muestras por segundo (estación 2)", "fs", 10, 360, 10, " Hz", redrawSampling),
      slider("Bits del conversor (estación 3)", "bits", 2, 11, 1, " bits", redrawSampling),
      slider("Armónicos de Fourier (estaciones 4 y 5)", "harmonics", 0, 200, 1, "", () => {
        redrawFourier();
        redrawSampling();
      }),
    );
    redrawSampling();
  }

  function exit() {
    ctx = null;
    flight = null;
  }

  function setParams(next) {
    params = next;
    analysis = params.analyses ? params.analyses[params.record.name] : null;
    nextPeak = 0;
    clock = 0;
    loadWindow();
  }

  function update(dt) {
    // Camara en vuelo.
    if (flight && ctx) {
      flight.t = Math.min(1, flight.t + dt / 1.4);
      const e = flight.t * flight.t * (3 - 2 * flight.t);
      ctx.camera.position.lerpVectors(flight.fromPos, flight.toPos, e);
      ctx.controls.target.lerpVectors(flight.fromTarget, flight.toTarget, e);
      if (flight.t >= 1) flight = null;
    }

    // Pulso del corazon sincronizado con los picos R del registro.
    if (analysis) {
      const peaks = analysis.peaks;
      const end = peaks[peaks.length - 1] / analysis.fs;
      clock += dt;
      if (clock > end) {
        clock = 0;
        nextPeak = 0;
      }
      while (nextPeak < peaks.length && peaks[nextPeak] / analysis.fs <= clock) {
        pulse = 1;
        nextPeak++;
      }
    }
    pulse = Math.max(0, pulse - PULSE_DECAY * dt);
    if (heartModel) {
      heartModel.beat(pulse);
    } else {
      heart.scale.setScalar(0.9 * (1 + 0.22 * pulse));
      heartMat.emissiveIntensity = 1 + 3 * pulse;
    }

    // Pulso que viaja por el camino.
    pathFlow.material.dashOffset -= dt * 2.5;
    travel = (travel + dt * 0.04) % 1;
    traveler.position.copy(path.getPointAt(travel));
  }

  const hs = (id, dx, y, st, dz = 0) => ({
    concept: id,
    position: [STATIONS.find((s) => s.id === st).x + dx, y, STATIONS.find((s) => s.id === st).z + dz],
  });

  return {
    id: "world",
    title: "Escena 0 · El camino completo del latido",
    text:
      "Aquí está todo el recorrido en un solo plano: el corazón late, el voltaje se mide cada instante (muestreo), cada medida se redondea a un número (cuantización), esos números se pueden descomponer en ondas simples (Fourier), eso da el espectro, y de los picos sale la frecuencia cardiaca. " +
      "Mueve la cámara con el ratón o usa los botones para volar a cada estación, y toca los ? para entender cada paso.",
    object3d,
    hotspots: [
      hs("latido", 2.8, 4.2, "heart"),
      hs("electrodo", 3.3, 3.3, "heart", 0.8),
      hs("senal", -4.8, 4.2, "sampling"),
      hs("muestreo", 4.8, 4.2, "sampling"),
      hs("nyquist", 4.8, 1.0, "sampling", 3.6),
      hs("cuantizacion", 4.8, 4.2, "quant"),
      hs("fourier", -4.8, 4.2, "fourier"),
      hs("armonico", 4.8, 4.2, "fourier"),
      hs("espectro", -4.8, 4.2, "spectrum"),
      hs("coef", 4.8, 4.2, "spectrum"),
      hs("fc", 4.8, 4.2, "beats"),
      hs("rr", -4.8, 4.2, "beats"),
    ],
    cameraPose: OVERVIEW,
    mobileShift: 0.25, // en celular: recentra lo que en escritorio queda a la derecha del panel
    enter,
    exit,
    update,
    setParams,
    getStats: () => ({ ...state }),
  };
}
