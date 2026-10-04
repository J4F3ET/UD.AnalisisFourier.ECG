import * as THREE from "three";

const CAMERA_POSE = { position: [4, 0, 16], target: [4, 0, 0] };
const MAX_TERMS = 20;
const DEFAULT_TERMS = 3;
const SPEED = 1.2; // rad/s de la frecuencia fundamental
const TRACE_POINTS = 360;
const CENTER = new THREE.Vector3(1.8, 0, 0); // origen de los epiciclos
const WAVE_X0 = 5.2; // donde empieza la onda trazada
const WAVE_DX = 0.017; // avance horizontal por muestra de la traza
const AMP = 1.6; // semialtura de la onda cuadrada ideal

// Onda cuadrada de semialtura AMP: sum_{k impar} (4 AMP / (pi k)) sin(k t).
function termFor(i) {
  const k = 2 * i + 1;
  return { k, radius: (4 * AMP) / (Math.PI * k) };
}

function ringGeometry() {
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export function createFourierSeriesScene() {
  const object3d = new THREE.Scene();
  object3d.background = new THREE.Color(0x07090f);

  const ringGeo = ringGeometry();
  const ringMat = new THREE.LineBasicMaterial({ color: 0x4dc3ff, transparent: true, opacity: 0.45 });
  const rings = [];
  for (let i = 0; i < MAX_TERMS; i++) {
    const ring = new THREE.Line(ringGeo, ringMat);
    ring.frustumCulled = false;
    object3d.add(ring);
    rings.push(ring);
  }

  const armPositions = new Float32Array((MAX_TERMS + 1) * 3);
  const armGeo = new THREE.BufferGeometry();
  armGeo.setAttribute("position", new THREE.BufferAttribute(armPositions, 3));
  const arm = new THREE.Line(armGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
  arm.frustumCulled = false;
  object3d.add(arm);

  const traceGeo = new THREE.BufferGeometry();
  traceGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRACE_POINTS * 3), 3));
  const trace = new THREE.Line(traceGeo, new THREE.LineBasicMaterial({ color: 0xff4d6d }));
  trace.frustumCulled = false;
  object3d.add(trace);

  const connectorGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const connector = new THREE.Line(connectorGeo, new THREE.LineBasicMaterial({ color: 0x5a6275 }));
  connector.frustumCulled = false;
  object3d.add(connector);

  // Onda cuadrada ideal como guia (dos periodos).
  const periodW = TRACE_POINTS * WAVE_DX * 0.5;
  const ideal = [];
  for (let p = 0; p < 2; p++) {
    const x0 = WAVE_X0 + p * periodW;
    ideal.push(
      new THREE.Vector3(x0, AMP, -0.1),
      new THREE.Vector3(x0 + periodW / 2, AMP, -0.1),
      new THREE.Vector3(x0 + periodW / 2, -AMP, -0.1),
      new THREE.Vector3(x0 + periodW, -AMP, -0.1),
    );
  }
  object3d.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ideal),
      new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35 }),
    ),
  );

  let terms = DEFAULT_TERMS;
  let phase = 0;
  const history = new Float32Array(TRACE_POINTS);
  let histCount = 0;
  let ctx = null;

  function renderStats() {
    if (!ctx) return;
    const top = 2 * terms - 1;
    ctx.statsEl.textContent = `Armónicos impares hasta ${top}·f₀ (${terms} círculos). La línea amarilla tenue es la onda cuadrada ideal.`;
  }

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    const wrapper = document.createElement("div");
    wrapper.className = "control";
    const caption = document.createElement("span");
    caption.textContent = "Número de términos (círculos)";
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "1";
    slider.max = String(MAX_TERMS);
    slider.step = "1";
    slider.value = String(terms);
    const valueEl = document.createElement("span");
    valueEl.className = "control-value";
    valueEl.textContent = String(terms);
    slider.addEventListener("input", () => {
      terms = Number(slider.value);
      valueEl.textContent = String(terms);
      histCount = 0;
      renderStats();
    });
    wrapper.append(caption, slider, valueEl);
    ctx.controlsEl.appendChild(wrapper);
    renderStats();
  }

  function exit() {
    ctx = null;
  }

  function update(dt) {
    phase += dt * SPEED;

    let x = CENTER.x;
    let y = CENTER.y;
    armPositions[0] = x;
    armPositions[1] = y;
    armPositions[2] = 0;
    for (let i = 0; i < MAX_TERMS; i++) {
      const ring = rings[i];
      if (i >= terms) {
        ring.visible = false;
        continue;
      }
      const { k, radius } = termFor(i);
      ring.visible = true;
      ring.position.set(x, y, 0);
      ring.scale.set(radius, radius, 1);
      x += radius * Math.cos(k * phase);
      y += radius * Math.sin(k * phase);
      armPositions[(i + 1) * 3] = x;
      armPositions[(i + 1) * 3 + 1] = y;
      armPositions[(i + 1) * 3 + 2] = 0;
    }
    armGeo.setDrawRange(0, terms + 1);
    armGeo.attributes.position.needsUpdate = true;

    // La muestra mas nueva queda en WAVE_X0 y la traza se desplaza hacia la derecha.
    if (histCount < TRACE_POINTS) histCount++;
    history.copyWithin(1, 0, TRACE_POINTS - 1);
    history[0] = y;
    const pos = traceGeo.attributes.position;
    for (let i = 0; i < histCount; i++) pos.setXYZ(i, WAVE_X0 + i * WAVE_DX, history[i], 0);
    traceGeo.setDrawRange(0, histCount);
    pos.needsUpdate = true;

    const c = connectorGeo.attributes.position;
    c.setXYZ(0, x, y, 0);
    c.setXYZ(1, WAVE_X0, y, 0);
    c.needsUpdate = true;
  }

  return {
    id: "fourier-series",
    title: "Interludio · Series de Fourier",
    text:
      "Idea central de todo el proyecto: una forma complicada se puede construir sumando ondas simples que suben y bajan suavemente. Cada círculo gira a su propia velocidad y la punta del último dibuja la curva roja. Sube el número de círculos y mira cómo la suma se parece cada vez más a una onda con esquinas.",
    object3d,
    hotspots: [
    { concept: "seno", position: [1.8, 2.6, 0] },
    { concept: "suma", position: [8.2, 2.3, 0] },
    { concept: "fourier", position: [8.2, -2.4, 0] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update,
    setParams: () => {},
    getStats: () => null,
  };
}
