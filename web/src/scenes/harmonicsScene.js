import * as THREE from "three";
import { trigCoefficients, reconstruct } from "../fourierCoefficients.js";
import { snrDb } from "../dsp/filters.js";
import { PALETTE, createBaseScene, makeFatLine, updateFatLine, cssColor } from "./visualKit.js";
import { createCheckpointCard } from "../math/checkpointCard.js";
import {
  seriesTex,
  coefTex,
  discreteCoefTex,
  periodicTex,
  sampledTex,
  partialSumTex,
} from "../math/formulas.js";

const CAMERA_POSE = { position: [2.5, 0.6, 20], target: [2.5, 0.6, 0] };
const WINDOW_SAMPLES = 2048; // potencia de 2: ventana de ~5.7 s a 360 Hz, sin relleno
const MAX_SLIDER = 250; // armonicos maximos del deslizador
const SHOWN = 80; // armonicos dibujados en las graficas de a_n y b_n
const WIDTH = 12;
const SWEEP_RATE = 12; // armonicos por segundo en la animacion
const CONTENT_OFFSET_X = 2.5;
const BAR_MAX_H = 1.3;
const COLOR_A = PALETTE.spectrum;
const COLOR_B = PALETTE.orange;

function makeBars(color) {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    SHOWN,
  );
  mesh.userData.color = new THREE.Color(color);
  mesh.frustumCulled = false;
  return mesh;
}

export function createHarmonicsScene() {
  // Las barras y la senal no usan luces ni rejilla; solo el fondo comun.
  const object3d = createBaseScene({ grid: false, fog: false });

  const group = new THREE.Group();
  group.position.x = CONTENT_OFFSET_X;
  object3d.add(group);

  const signalGroup = new THREE.Group();
  signalGroup.position.set(0, 3.2, 0);
  group.add(signalGroup);
  const original = makeFatLine(WINDOW_SAMPLES, PALETTE.gray, { width: 2.5, opacity: 0.8 });
  const recon = makeFatLine(WINDOW_SAMPLES, PALETTE.signal, { width: 3, glow: 1.5 });
  recon.position.z = 0.05;
  signalGroup.add(original, recon);

  // Graficas de a_n (arriba) y b_n (abajo), con eje en cero.
  function chartGroup(y, color) {
    const g = new THREE.Group();
    g.position.set(0, y, 0);
    const axis = makeFatLine(2, color, { width: 1.5, opacity: 0.4 });
    updateFatLine(axis, [-WIDTH / 2, 0, 0, WIDTH / 2, 0, 0]);
    g.add(axis);
    const bars = makeBars(color);
    g.add(bars);
    group.add(g);
    return bars;
  }
  const barsA = chartGroup(0.6, COLOR_A);
  const barsB = chartGroup(-2.2, COLOR_B);

  // Marca vertical del ultimo armonico incluido.
  const cursor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.03, 5.6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  );
  cursor.position.set(0, -0.8, -0.1);
  group.add(cursor);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  let ctx = null;
  let params = null;
  let coefs = null;
  let ref = null; // ventana original usada
  let fs = 360;
  let count = 5;
  let animating = false;
  let sweep = 0;
  let sliderEl = null;
  let animEl = null;
  let tableBody = null;
  let valueEl = null;
  let card = null; // ficha de checkpoints; se recrea en cada enter()

  const barX = (n) => ((n - 0.5) / SHOWN - 0.5) * WIDTH;

  // Valores de la ficha. T = WINDOW_SAMPLES / fs; N de la suma = `count`.
  function senalValue() {
    const T = WINDOW_SAMPLES / fs;
    return {
      text: `La tratamos como periódica: suponemos que esta ventana de ${T.toFixed(2)} s se repite.`,
      tex: periodicTex(T),
    };
  }

  function funcionValue() {
    return {
      text: `No tiene fórmula: es el ECG real, medido ${fs} veces por segundo.`,
      tex: sampledTex(fs),
    };
  }

  function comoSaleValue() {
    if (!coefs) return { text: "Sin coeficientes todavía." };
    return {
      text: "Arriba ves esta suma dibujada: con pocos armónicos sale suave; con muchos, recupera el latido.",
      tex: partialSumTex(count, coefs.a, coefs.b, 2),
    };
  }

  function cardValues() {
    return {
      senal: senalValue(),
      funcion: funcionValue(),
      paraQue: {
        text: "Descomponer el latido en armónicos: los primeros dan la forma lenta y la frecuencia cardiaca; los altos, los picos del QRS.",
      },
      queHacemos: {
        text: "La integral se calcula como suma sobre las muestras (Δt = T/N): por eso aparece 2/N.",
        tex: [seriesTex(), coefTex(), discreteCoefTex()],
      },
      comoSale: comoSaleValue(),
    };
  }

  function drawBars(bars, arr, scale) {
    const w = (WIDTH / SHOWN) * 0.7;
    for (let n = 1; n <= SHOWN; n++) {
      const v = n < arr.length ? arr[n] : 0;
      const h = Math.max(Math.abs(v) * scale * BAR_MAX_H, 0.002);
      dummy.position.set(barX(n), (v * scale * BAR_MAX_H) / 2, 0);
      dummy.scale.set(w, h, 0.1);
      dummy.updateMatrix();
      bars.setMatrixAt(n - 1, dummy.matrix);
      // Incluidos hasta N: color pleno; el resto, atenuado.
      colorTmp.copy(bars.userData.color).multiplyScalar(n <= count ? 1.3 : 0.22);
      bars.setColorAt(n - 1, colorTmp);
    }
    bars.instanceMatrix.needsUpdate = true;
    bars.instanceColor.needsUpdate = true;
  }

  function drawLine(line, data, scale) {
    updateFatLine(line, (out) => {
      for (let i = 0; i < data.length; i++) {
        out[i * 3] = (i / (data.length - 1) - 0.5) * WIDTH;
        out[i * 3 + 1] = data[i] * scale;
        out[i * 3 + 2] = 0;
      }
    });
  }

  function fmt(v) {
    return (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(4);
  }

  function renderTable() {
    if (!tableBody || !coefs) return;
    tableBody.replaceChildren();
    const rows = [];
    for (let n = 1; n <= 5; n++) rows.push(n);
    if (count > 5) rows.push(count);
    for (const n of rows) {
      const tr = tableBody.insertRow();
      if (n === count && count > 5) tr.className = "current";
      tr.insertCell().textContent = String(n);
      tr.insertCell().textContent = fmt(coefs.a[n]);
      tr.insertCell().textContent = fmt(coefs.b[n]);
    }
  }

  function renderStats() {
    if (!ctx || !coefs) return;
    const f0 = fs / coefs.N;
    const approx = reconstruct(coefs, count);
    const snr = snrDb(ref, approx);
    const snrTxt = Number.isFinite(snr) ? `${snr.toFixed(1)} dB` : "∞";
    ctx.statsEl.textContent =
      `a₀/2 (valor medio) = ${(coefs.a[0] / 2).toFixed(4)} mV\n` +
      `ω₀ = 2π f₀, f₀ = ${f0.toFixed(4)} Hz (T = ${(coefs.N / fs).toFixed(2)} s)\n` +
      `Armónicos incluidos: n = 1 … ${count} (hasta ${(count * f0).toFixed(1)} Hz)\n` +
      `Fidelidad de la reconstrucción (SNR): ${snrTxt}`;
  }

  function update_() {
    if (!coefs) return;
    const approx = reconstruct(coefs, count);
    drawLine(recon, approx, 1.2);
    // Escala comun para a_n y b_n, para que se puedan comparar.
    let max = 1e-12;
    for (let n = 1; n <= SHOWN; n++) max = Math.max(max, Math.abs(coefs.a[n]), Math.abs(coefs.b[n]));
    drawBars(barsA, coefs.a, 1 / max);
    drawBars(barsB, coefs.b, 1 / max);
    cursor.position.x = barX(Math.min(count, SHOWN)) + WIDTH / SHOWN / 2;
    cursor.visible = count > 0 && count <= SHOWN;
    renderTable();
    renderStats();
    if (card) card.update("comoSale", comoSaleValue());
  }

  function setCount(n) {
    count = Math.max(0, Math.min(MAX_SLIDER, Math.round(n)));
    if (sliderEl) sliderEl.value = String(count);
    if (valueEl) valueEl.textContent = String(count);
    update_();
  }

  function loadWindow() {
    if (!params) return;
    const src = params.filtered;
    fs = params.record.fs;
    ref = Float64Array.from(src.subarray ? src.subarray(0, WINDOW_SAMPLES) : src.slice(0, WINDOW_SAMPLES));
    coefs = trigCoefficients(ref);
    drawLine(original, ref, 1.2);
    if (card) {
      card.update("senal", senalValue());
      card.update("funcion", funcionValue());
    }
    update_();
  }

  function enter(newCtx) {
    ctx = newCtx;
    ctx.controlsEl.replaceChildren();
    card = createCheckpointCard(cardValues());

    const wrapper = document.createElement("div");
    wrapper.className = "control";
    const caption = document.createElement("span");
    caption.textContent = "Armónicos incluidos (n)";
    sliderEl = document.createElement("input");
    sliderEl.type = "range";
    sliderEl.min = "0";
    sliderEl.max = String(MAX_SLIDER);
    sliderEl.step = "1";
    sliderEl.value = String(count);
    valueEl = document.createElement("span");
    valueEl.className = "control-value";
    valueEl.textContent = String(count);
    sliderEl.addEventListener("input", () => {
      animating = false;
      if (animEl) animEl.checked = false;
      setCount(Number(sliderEl.value));
    });
    wrapper.append(caption, sliderEl, valueEl);

    const animWrap = document.createElement("label");
    animWrap.className = "check";
    animEl = document.createElement("input");
    animEl.type = "checkbox";
    animEl.checked = animating;
    animEl.addEventListener("change", () => {
      animating = animEl.checked;
      if (animating) sweep = count >= MAX_SLIDER ? 0 : count;
    });
    const animCaption = document.createElement("span");
    animCaption.textContent = "Animar: sumar armónicos en vivo";
    animWrap.append(animEl, animCaption);

    const legend = document.createElement("div");
    legend.className = "legend";
    for (const [color, text] of [
      [COLOR_A, "aₙ (coeficientes de coseno)"],
      [COLOR_B, "bₙ (coeficientes de seno)"],
      [PALETTE.gray, "ECG original"],
      [PALETTE.signal, "Reconstrucción con n armónicos"],
    ]) {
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

    const table = document.createElement("table");
    table.className = "diag-table";
    const head = table.createTHead().insertRow();
    for (const h of ["n", "aₙ", "bₙ"]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.appendChild(th);
    }
    tableBody = table.createTBody();

    ctx.controlsEl.append(card.el, wrapper, animWrap, legend, table);
    update_();
  }

  function exit() {
    ctx = null;
    sliderEl = animEl = tableBody = valueEl = null;
    card = null;
    animating = false;
  }

  function setParams(next) {
    params = next;
    loadWindow();
  }

  function update(dt) {
    if (!animating || !coefs) return;
    sweep += dt * SWEEP_RATE;
    if (sweep > MAX_SLIDER) sweep = 0;
    const n = Math.floor(sweep);
    if (n !== count) setCount(n);
  }

  return {
    id: "harmonics",
    title: "Interludio · Los armónicos del ECG",
    text:
      "Un latido repetido también se puede armar sumando ondas simples; cada una se llama armónico. Las barras muestran cuánto pesa cada una: azul para su parte de coseno (aₙ) y naranja para su parte de seno (bₙ). Sube n y mira cómo la curva roja se acerca al ECG gris. Los pocos primeros dan la forma lenta; el pico angosto del latido necesita muchos más.",
    object3d,
    hotspots: [
    { concept: "ecg", position: [9.2, 4.9, 0] },
    { concept: "fourier", position: [9.2, 2.6, 0] },
    { concept: "coef", position: [9.2, 1.4, 0] },
    { concept: "coef", position: [9.2, -1.5, 0] },
    { concept: "armonico", position: [3.0, 2.2, 0] },
    { concept: "gibbs", position: [9.2, 3.7, 0] },
    ],
    cameraPose: CAMERA_POSE,
    mobileShift: 0.1, // en celular: recentra lo que en escritorio queda a la derecha del panel
    enter,
    exit,
    update,
    setParams,
    getStats: () => (coefs ? { count, a: coefs.a, b: coefs.b } : null),
  };
}
