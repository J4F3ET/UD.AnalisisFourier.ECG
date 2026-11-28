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
  }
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
