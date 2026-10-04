// Escena 0: un unico plano gigante con todo el recorrido del latido desplegado en
// estaciones (serpentina). La camara vuela entre estaciones o se mueve libre.
import * as THREE from "three";
import { trigCoefficients, reconstruct } from "../fourierCoefficients.js";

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

function makeText(text, { width = 8, height = 1, font = 44, color = "#e6e9f2" } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(1024 * (height / width));
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 5;
  function set(next) {
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.font = `bold ${font}px sans-serif`;
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(next, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
  }
  set(text);
  sprite.userData.setText = set;
  return sprite;
}

function makeLine(n, color, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  line.frustumCulled = false;
  return line;
}

function makeDots(color, radius = 0.06) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(radius, 8, 6),
    new THREE.MeshBasicMaterial({ color }),
    N,
  );
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

function makeSegments(color, opacity, maxSegments) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(maxSegments * 6), 3));
  const seg = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  seg.frustumCulled = false;
  return seg;
}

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
      new THREE.BoxGeometry(11, 0.15, 7),
      new THREE.MeshStandardMaterial({ color: 0x1a2238, transparent: true, opacity: 0.85 }),
    );
    pad.position.set(0, 0.05, 0);
    g.add(pad);

    const title = makeText(`${st.n} · ${st.name}`, { width: 11, height: 1.1, font: 46, color: "#ffd166" });
    title.position.set(0, 5.6, 0);
    g.add(title);
  }

  // Camino que une las estaciones y un pulso que viaja por el.
  const waypoints = STATIONS.map((st) => new THREE.Vector3(st.x, 0.2, st.z + 4.2));
  const pathPts = [];
  for (let i = 0; i < waypoints.length; i++) pathPts.push(waypoints[i]);
  const path = new THREE.CatmullRomCurve3(pathPts, false, "catmullrom", 0.1);
  object3d.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(path.getPoints(200)),
      new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35 }),
    ),
  );
  const traveler = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xff4d6d }),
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
  for (const [px, py] of [[-1.9, 3.3], [1.9, 3.3], [1.4, 0.7], [-1.4, 0.7]]) {
    const e = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x4dc3ff, emissive: 0x4dc3ff, emissiveIntensity: 0.4 }),
    );
    e.rotation.x = Math.PI / 2;
    e.position.set(px, py, 0.5);
    local.heart.add(e);
  }
  const heartNote = makeText("El corazón late: voltaje continuo", { width: 9, height: 0.8, font: 40, color: "#8b93a7" });
  heartNote.position.set(0, 4.5, 0);
  local.heart.add(heartNote);

  // --- Estacion 2: muestreo --------------------------------------------------
  const analogLine = makeLine(N, 0x5a6275, 0.9);
  analogLine.position.y = 0.1;
  local.sampling.add(analogLine);
  const sampledDots = makeDots(0xffd166);
  local.sampling.add(sampledDots);
  const samplingStems = makeSegments(0xffd166, 0.45, N);
  local.sampling.add(samplingStems);
  const rebuiltLine = makeLine(N, 0xffa94d, 1);
  rebuiltLine.position.z = 0.05;
  local.sampling.add(rebuiltLine);
  const samplingNote = makeText("", { width: 10, height: 0.8, font: 30, color: "#ffd166" });
  samplingNote.position.set(0, 0.8, 3.6);
  local.sampling.add(samplingNote);

  // --- Estacion 3: cuantizacion ---------------------------------------------
  const quantLevels = makeSegments(0x4dc3ff, 0.25, 200);
  local.quant.add(quantLevels);
  const quantGhost = makeDots(0x5a6275, 0.05);
  local.quant.add(quantGhost);
  const quantDots = makeDots(0x7bd88f, 0.07);
  local.quant.add(quantDots);
  const quantErr = makeSegments(0xff4d6d, 0.7, N);
  local.quant.add(quantErr);
  const quantNote = makeText("", { width: 10, height: 0.8, font: 30, color: "#7bd88f" });
  quantNote.position.set(0, 0.8, 3.6);
  local.quant.add(quantNote);

  // --- Estacion 4: Fourier ---------------------------------------------------
  const fourOrig = makeLine(N, 0x5a6275, 0.8);
  const fourRecon = makeLine(N, 0xff4d6d, 1);
  fourRecon.position.z = 0.05;
  local.fourier.add(fourOrig, fourRecon);
  const fourierNote = makeText("", { width: 10, height: 0.8, font: 30, color: "#ff4d6d" });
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
  const mark60 = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, 4.2, 0)]),
    new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.15, gapSize: 0.1 }),
  ).computeLineDistances();
  mark60.position.x = (60 / MAX_HZ - 0.5) * W;
  local.spectrum.add(mark60);
  const mark60Text = makeText("60 Hz (red eléctrica)", { width: 4, height: 0.6, font: 34, color: "#ffd166" });
  mark60Text.position.set(mark60.position.x, 4.6, 0);
  local.spectrum.add(mark60Text);
  const axisText = makeText("0 Hz  →  100 Hz", { width: 5, height: 0.6, font: 34, color: "#8b93a7" });
  axisText.position.set(0, 0.8, 3.6);
  local.spectrum.add(axisText);

  // --- Estacion 6: latidos y FC ----------------------------------------------
  const beatLine = makeLine(N, 0xff4d6d, 1);
  local.beats.add(beatLine);
  const peakMarks = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.14, 0.4, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    64,
  );
  peakMarks.count = 0;
  peakMarks.frustumCulled = false;
  local.beats.add(peakMarks);
  const fcText = makeText("", { width: 10, height: 1.2, font: 62, color: "#e6e9f2" });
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
    const pos = line.geometry.attributes.position;
    for (let i = 0; i < count; i++) pos.setXYZ(i, xAt(i), yFn(values[i]), 0);
    pos.needsUpdate = true;
    line.geometry.setDrawRange(0, count);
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

  function setSegments(seg, list) {
    const pos = seg.geometry.attributes.position;
    list.forEach(([x1, y1, x2, y2], k) => {
      pos.setXYZ(2 * k, x1, y1, 0);
      pos.setXYZ(2 * k + 1, x2, y2, 0);
    });
    pos.needsUpdate = true;
    seg.geometry.setDrawRange(0, list.length * 2);
  }

  function redrawSampling() {
    if (!win) return;
    const idx = sampleIndices();
    const vals = idx.map((i) => win[i]);

    setDots(sampledDots, idx, vals);
    setSegments(
      samplingStems,
      idx.map((i, j) => [xAt(i), yOf(mu), xAt(i), yOf(vals[j])]),
    );
    const pos = rebuiltLine.geometry.attributes.position;
    idx.forEach((i, j) => pos.setXYZ(j, xAt(i), yOf(vals[j]), 0));
    pos.needsUpdate = true;
    rebuiltLine.geometry.setDrawRange(0, idx.length);

    const nyq = state.fs / 2;
    samplingNote.userData.setText(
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

    quantNote.userData.setText(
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
    fourierNote.userData.setText(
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
      color.set(0x4dc3ff).multiplyScalar(n <= state.harmonics ? 1 : 0.25);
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
    fcText.userData.setText(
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
    heart.scale.setScalar(0.9 * (1 + 0.22 * pulse));
    heartMat.emissiveIntensity = 1 + 3 * pulse;

    // Pulso que viaja por el camino.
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
    enter,
    exit,
    update,
    setParams,
    getStats: () => ({ ...state }),
  };
}
