import katex from "katex";
import "katex/dist/katex.min.css";

/**
 * Renderiza una cadena LaTeX dentro de un elemento del DOM.
 * KaTeX va empaquetado por Vite (sin CDN), así que funciona sin internet.
 */
export function renderTex(el, tex, { display = false } = {}) {
  katex.render(tex, el, {
    displayMode: display,
    throwOnError: false,
    output: "html",
  });
}

/** Devuelve el HTML de la fórmula como cadena (útil para plantillas). */
export function texToHtml(tex, display = false) {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false,
    output: "html",
  });
}
