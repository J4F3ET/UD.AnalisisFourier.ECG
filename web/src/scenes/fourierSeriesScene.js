import * as THREE from "three";
import { PALETTE, createBaseScene, makeFatLine, updateFatLine, instanceFatLine } from "./visualKit.js";
import { createCheckpointCard } from "../math/checkpointCard.js";
import { squareWaveTex, squareCoefTex, squarePartialSumTex } from "../math/formulas.js";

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

// Ficha: con `terms` círculos el armónico más alto es k = 2·terms − 1.
// squarePartialSumTex(N, ...) suma los impares n <= N, así que N = 2·terms − 1.
function comoSaleValue(terms) {
  return {
    text: "Con más términos la suma se parece más a la cuadrada; cerca de los saltos queda un pico de ~9 % (fenómeno de Gibbs).",
    tex: squarePartialSumTex(2 * terms - 1, AMP),
  };
}

function ringPositions() {
  const out = new Float32Array(65 * 3);
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    out[i * 3] = Math.cos(a);
    out[i * 3 + 1] = Math.sin(a);
  }
  return out;
}

export function createFourierSeriesScene() {
  const object3d = createBaseScene({ grid: false, fog: false });

  // Los aros comparten geometria y material (el radio es la escala del objeto).
  const ringTemplate = makeFatLine(65, PALETTE.spectrum, { width: 2.5, opacity: 0.55, glow: 1.3 });
  updateFatLine(ringTemplate, ringPositions());
  const rings = [];
  for (let i = 0; i < MAX_TERMS; i++) {
    const ring = instanceFatLine(ringTemplate);
    object3d.add(ring);
    rings.push(ring);
  }

  const armPositions = new Float32Array((MAX_TERMS + 1) * 3);
  const arm = makeFatLine(MAX_TERMS + 1, 0xc9d1e3, { width: 2.5 });
  object3d.add(arm);

  const trace = makeFatLine(TRACE_POINTS, PALETTE.signal, { width: 4, glow: 1.6 });
  object3d.add(trace);

  const connector = makeFatLine(2, PALETTE.gray, { width: 1.5 });
  object3d.add(connector);

  // Punta brillante del ultimo circulo: de ahi sale la curva roja.
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.signal).multiplyScalar(3) }),
  );
  object3d.add(tip);

  // Onda cuadrada ideal como guia (dos periodos).
  const periodW = TRACE_POINTS * WAVE_DX * 0.5;
  const ideal = [];
  for (let p = 0; p < 2; p++) {
    const x0 = WAVE_X0 + p * periodW;
    ideal.push(
      x0, AMP, -0.1,
      x0 + periodW / 2, AMP, -0.1,
      x0 + periodW / 2, -AMP, -0.1,
      x0 + periodW, -AMP, -0.1,
    );
  }
  const idealLine = makeFatLine(ideal.length / 3, PALETTE.yellow, { width: 2, opacity: 0.35 });
  updateFatLine(idealLine, ideal);
  object3d.add(idealLine);

  let terms = DEFAULT_TERMS;
  let card = null; // ficha de checkpoints; se recrea en cada enter()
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
    card = createCheckpointCard({
      senal: {
        text: "Periódica: se repite igual cada T = 2π.",
        tex: "f(t+2\\pi)=f(t)",
      },
      funcion: {
        text: "La onda cuadrada: vale +1.6 media vuelta y −1.6 la otra media.",
        tex: squareWaveTex(String(AMP)),
      },
      paraQue: {
        text: "Es el ejemplo base: muestra que hasta una señal con saltos se arma sumando senos. Es la misma idea que usaremos con el ECG.",
      },
      queHacemos: {
        text: "Calculamos sus coeficientes de Fourier con la integral de clase. Aquí A = 1.6, así que b₁ = 4·1.6/π ≈ 2.037, b₃ ≈ 0.679, b₅ ≈ 0.407.",
        tex: squareCoefTex(),
      },
      comoSale: comoSaleValue(terms),
    });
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
      if (card) card.update("comoSale", comoSaleValue(terms));
      renderStats();
    });
    wrapper.append(caption, slider, valueEl);
    ctx.controlsEl.append(card.el, wrapper);
    renderStats();
  }

  function exit() {
    ctx = null;
    card = null;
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
    updateFatLine(arm, armPositions, terms + 1);
    tip.position.set(x, y, 0.02);

    // La muestra mas nueva queda en WAVE_X0 y la traza se desplaza hacia la derecha.
    if (histCount < TRACE_POINTS) histCount++;
    history.copyWithin(1, 0, TRACE_POINTS - 1);
    history[0] = y;
    updateFatLine(
      trace,
      (out) => {
        for (let i = 0; i < histCount; i++) {
          out[i * 3] = WAVE_X0 + i * WAVE_DX;
          out[i * 3 + 1] = history[i];
          out[i * 3 + 2] = 0;
        }
      },
      histCount,
    );

    updateFatLine(connector, [x, y, 0, WAVE_X0, y, 0]);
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
