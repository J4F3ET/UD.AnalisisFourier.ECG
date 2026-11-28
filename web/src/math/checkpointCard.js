import { renderTex } from "./latex.js";

// Bloques en orden fijo: clave interna -> encabezado visible.
const BLOCKS = [
  { key: "senal", title: "Señal" },
  { key: "funcion", title: "Qué función es" },
  { key: "paraQue", title: "Para qué sirve" },
  { key: "queHacemos", title: "Qué le hacemos" },
  { key: "comoSale", title: "Cómo sale la señal" },
];

function toList(tex) {
  if (tex == null) return [];
  return Array.isArray(tex) ? tex : [tex];
}

/** Rellena un bloque (sin tocar el encabezado) con texto y/o fórmulas. */
function fillBlock(block, { text, tex } = {}) {
  // Quita lo anterior y deja solo el <h4>.
  const h4 = block.querySelector("h4");
  while (block.lastChild && block.lastChild !== h4) {
    fitObserver?.unobserve(block.lastChild);
    block.removeChild(block.lastChild);
  }

  if (text) {
    const p = document.createElement("p");
    p.textContent = text;
    block.appendChild(p);
  }

  for (const t of toList(tex)) {
    const div = document.createElement("div");
    div.className = "cp-tex";
    renderTex(div, t, { display: true });
    block.appendChild(div);
    fitObserver?.observe(div);
  }
}

// Encoge cada formula hasta que quepa a lo ancho del panel (minimo 62 %), para
// que no quede cortada; el scroll horizontal queda solo como ultimo recurso.
const MIN_SCALE = 0.62;
function fitTex(div) {
  const katexEl = div.querySelector(".katex-display > .katex, .katex");
  if (!katexEl || div.clientWidth === 0) return;
  katexEl.style.fontSize = "";
  // Ancho real de la formula (la caja de KaTeX ocupa todo el renglon). Margen del
  // 3 %: las correcciones de cursiva de KaTeX sobresalen 1–2 px y harian aparecer
  // una barra de desplazamiento casi vacia.
  let left = Infinity;
  let right = -Infinity;
  for (const b of katexEl.querySelectorAll(".base")) {
    const r = b.getBoundingClientRect();
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
  }
  const width = Math.max(right - left, div.scrollWidth > div.clientWidth ? div.scrollWidth : 0);
  const overflow = width / (div.clientWidth * 0.97);
  if (overflow > 1) {
    // Tamano base en em respecto al contenedor (1.0 en escritorio, 0.92 en celular).
    const baseEm = parseFloat(getComputedStyle(katexEl).fontSize) / parseFloat(getComputedStyle(div).fontSize);
    katexEl.style.fontSize = `${(baseEm * Math.max(MIN_SCALE, 1 / overflow)).toFixed(3)}em`;
  }
}
const fitObserver =
  typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver((entries) => {
        for (const e of entries) fitTex(e.target);
      });

// Las fuentes de KaTeX cargan despues del primer dibujo y cambian el ancho de las
// formulas sin cambiar el del contenedor: al terminar de cargar se reajustan todas.
if (typeof document !== "undefined" && document.fonts) {
  const refitAll = () => document.querySelectorAll(".cp-tex").forEach(fitTex);
  document.fonts.addEventListener?.("loadingdone", refitAll);
  document.fonts.ready.then(refitAll);
}

/**
 * Tarjeta de checkpoints del proyecto.
 * values: { senal, funcion, paraQue, queHacemos, comoSale }
 *   cada valor es { text?: string, tex?: string | string[] }
 * Devuelve { el, update(key, { text, tex }) }.
 */
export function createCheckpointCard(values = {}) {
  const el = document.createElement("section");
  el.className = "checkpoint-card";

  const title = document.createElement("div");
  title.className = "cp-title";
  title.textContent = "Checkpoints del proyecto";
  el.appendChild(title);

  const blocks = new Map();
  for (const { key, title: label } of BLOCKS) {
    const block = document.createElement("div");
    block.className = "cp-item";
    block.dataset.key = key;

    const h4 = document.createElement("h4");
    h4.textContent = label;
    block.appendChild(h4);

    fillBlock(block, values[key]);
    el.appendChild(block);
    blocks.set(key, block);
  }

  function update(key, data) {
    const block = blocks.get(key);
    if (!block) return;
    fillBlock(block, data);
  }

  return { el, update };
}
