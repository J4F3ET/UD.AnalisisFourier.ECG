// Kit visual compartido: paleta, escena base, lineas gruesas y etiquetas nitidas.
// Sin estado global salvo el registro de materiales de linea gruesa (ver abajo).
import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

export const PALETTE = {
  background: 0x07090f,
  signal: 0xff4d6d,
  spectrum: 0x4dc3ff,
  yellow: 0xffd166,
  green: 0x7bd88f,
  violet: 0xc792ea,
  gray: 0x5a6275,
  orange: 0xffa94d,
  gridMajor: 0x2a3350,
  gridMinor: 0x161b2b,
};

export function cssColor(hex) {
  return typeof hex === "string" ? hex : `#${hex.toString(16).padStart(6, "0")}`;
}

// ---------------------------------------------------------------------------
// Escena base
// ---------------------------------------------------------------------------

export function createBaseScene({
  background = PALETTE.background,
  fog = true,
  fogNear = 18,
  fogFar = 40,
  grid = true,
  gridSize = 12,
  gridDivisions = 24,
  gridY = -2,
} = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  if (fog) scene.fog = new THREE.Fog(background, fogNear, fogFar);
  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const light = new THREE.DirectionalLight(0xffffff, 1.2);
  light.position.set(5, 10, 8);
  scene.add(light);
  if (grid) {
    const helper = new THREE.GridHelper(gridSize, gridDivisions, PALETTE.gridMajor, PALETTE.gridMinor);
    helper.position.y = gridY;
    scene.add(helper);
  }
  return scene;
}

// ---------------------------------------------------------------------------
// Lineas gruesas (Line2 / LineSegments2). El ancho se da en pixeles CSS.
// ---------------------------------------------------------------------------

// Registro de materiales vivos: el manager llama a setFatLineResolution() al
// redimensionar, y las lineas nuevas heredan la ultima resolucion conocida.
const fatMaterials = new Set();
const fatResolution = new THREE.Vector2(1, 1);

export function setFatLineResolution(width, height) {
  fatResolution.set(width, height);
  for (const material of fatMaterials) material.resolution.set(width, height);
}

// glow > 1 multiplica el color (HDR) para que el bloom lo haga brillar.
function makeFatMaterial(color, { width, opacity, glow, dashed, dashSize, gapSize }) {
  const material = new LineMaterial({
    color,
    linewidth: width,
    transparent: opacity < 1,
    opacity,
    worldUnits: false,
    dashed,
    dashSize,
    gapSize,
  });
  if (glow !== 1) material.color.multiplyScalar(glow);
  material.resolution.copy(fatResolution);
  fatMaterials.add(material);
  return material;
}

// dashed: linea punteada; tras actualizar posiciones llama a line.computeLineDistances()
// y anima material.dashOffset si quieres flujo.
export function makeFatLine(
  n,
  color,
  { width = 3, opacity = 1, glow = 1, dashed = false, dashSize = 0.3, gapSize = 0.2 } = {},
) {
  const geometry = new LineGeometry();
  geometry.setPositions(new Float32Array(n * 3));
  const material = makeFatMaterial(color, { width, opacity, glow, dashed, dashSize, gapSize });

  const line = new Line2(geometry, material);
  // Los buffers se reescriben cada frame y no se recalcula la esfera envolvente.
  line.frustumCulled = false;
  line.userData.pointCount = n;
  line.userData.scratch = new Float32Array(n * 3);
  return line;
}

// positions: Float32Array/Array plano xyz de n*3, o una funcion fill(buffer)
// que escribe xyz plano en un buffer reutilizable de n*3.
// count (opcional): puntos a dibujar (<= n); el resto del buffer se ignora.
// LineGeometry.setPositions recrea buffers; aqui se reescribe in situ el buffer
// intercalado (pares inicio/fin de cada segmento) y solo se sube a la GPU.
export function updateFatLine(line, positions, count = line.userData.pointCount) {
  let src = positions;
  if (typeof positions === "function") {
    src = line.userData.scratch;
    positions(src);
  }
  const segments = Math.max(Math.min(count, line.userData.pointCount) - 1, 0);
  const interleaved = line.geometry.attributes.instanceStart.data;
  const dst = interleaved.array;
  line.geometry.instanceCount = segments;
  for (let i = 0, o = 0; i < segments; i++, o += 6) {
    const s = i * 3;
    dst[o] = src[s];
    dst[o + 1] = src[s + 1];
    dst[o + 2] = src[s + 2];
    dst[o + 3] = src[s + 3];
    dst[o + 4] = src[s + 4];
    dst[o + 5] = src[s + 5];
  }
  interleaved.needsUpdate = true;
}

// Otra linea gruesa que comparte geometria y material con template (p. ej. los aros
// de epiciclos). No se libera por separado: disposeFatLine(template) basta.
export function instanceFatLine(template) {
  const line = new Line2(template.geometry, template.material);
  line.frustumCulled = false;
  return line;
}

export function disposeFatLine(line) {
  fatMaterials.delete(line.material);
  line.geometry.dispose();
  line.material.dispose();
}

// Segmentos sueltos gruesos (pares inicio/fin independientes), hasta maxSegments.
export function makeFatSegments(maxSegments, color, { width = 2, opacity = 1, glow = 1 } = {}) {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(new Float32Array(maxSegments * 6));
  geometry.instanceCount = 0;
  const material = makeFatMaterial(color, { width, opacity, glow, dashed: false, dashSize: 1, gapSize: 1 });
  const seg = new LineSegments2(geometry, material);
  seg.frustumCulled = false;
  seg.userData.maxSegments = maxSegments;
  return seg;
}

// list: [[x1, y1, x2, y2], ...] en el plano z = 0.
export function updateFatSegments(seg, list) {
  const count = Math.min(list.length, seg.userData.maxSegments);
  const interleaved = seg.geometry.attributes.instanceStart.data;
  const dst = interleaved.array;
  for (let k = 0, o = 0; k < count; k++, o += 6) {
    const [x1, y1, x2, y2] = list[k];
    dst[o] = x1;
    dst[o + 1] = y1;
    dst[o + 2] = 0;
    dst[o + 3] = x2;
    dst[o + 4] = y2;
    dst[o + 5] = 0;
  }
  seg.geometry.instanceCount = count;
  interleaved.needsUpdate = true;
}

export const disposeFatSegments = disposeFatLine;

// ---------------------------------------------------------------------------
// Barras de espectro: gradiente por altura (t en 0..1), con brillo HDR opcional
// en las altas (glow > 0) para que el bloom las resalte.
// ---------------------------------------------------------------------------

const BAR_LOW = new THREE.Color(0x1d5f9a);
const BAR_HIGH = new THREE.Color(0x6fd2ff).multiplyScalar(0.7);

export function barGradient(t, out, glow = 0) {
  const k = Math.min(Math.max(t, 0), 1);
  out.lerpColors(BAR_LOW, BAR_HIGH, k);
  if (glow > 0) out.multiplyScalar(1 + glow * k);
  return out;
}

// ---------------------------------------------------------------------------
// Etiquetas de texto nitidas (sprite con canvas a 2x y ancho medido)
// ---------------------------------------------------------------------------

const LABEL_FONT_PX = 56; // 28 px logicos a 2x
const LABEL_CANVAS_H = 128; // 64 px logicos a 2x
const LABEL_PAD_X = 24;
const PILL_PAD_X = 22;
const PILL_MARGIN_Y = 18;

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLabel(canvas, text, color, { font, bold, pill }) {
  const ctx = canvas.getContext("2d");
  const fontSpec = `${bold ? "bold " : ""}${LABEL_FONT_PX}px ${font}`;
  ctx.font = fontSpec;
  const pad = pill ? LABEL_PAD_X + PILL_PAD_X : LABEL_PAD_X;
  const width = Math.ceil(ctx.measureText(text).width) + pad * 2;
  // Cambiar el tamano del canvas reinicia el contexto: la fuente se fija de nuevo.
  canvas.width = Math.max(width, 2);
  canvas.height = LABEL_CANVAS_H;
  if (pill && text) {
    // Pastilla oscura translucida: el texto se lee aunque pase una senal gruesa detras.
    const h = canvas.height - PILL_MARGIN_Y * 2;
    roundRectPath(ctx, LABEL_PAD_X, PILL_MARGIN_Y, canvas.width - LABEL_PAD_X * 2, h, h / 2);
    ctx.fillStyle = "rgba(7, 9, 15, 0.9)";
    ctx.fill();
  }
  ctx.font = fontSpec;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 6;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
}

// alto: alto del sprite en unidades de escena (el ancho sale del texto medido); el
// texto ocupa ~44 % de ese alto. pill: fondo oscuro translucido redondeado.
// Devuelve un THREE.Sprite con sprite.setText(texto) para cambiar el contenido.
export function makeLabel(
  text,
  {
    color = 0xffffff,
    alto = 0.75,
    font = "sans-serif",
    bold = false,
    pill = false,
    renderOrder = 10,
    depthTest = false,
  } = {},
) {
  const canvas = document.createElement("canvas");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // depthTest apagado + renderOrder alto: lineas y barras no tapan el texto.
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = renderOrder;

  const css = cssColor(color);
  let lastWidth = 0;
  sprite.setText = (next) => {
    drawLabel(canvas, next, css, { font, bold, pill });
    // Una textura ya subida a la GPU tiene almacenamiento de tamano fijo: si el texto
    // cambia de ancho hay que liberarla para que se recree con las nuevas dimensiones.
    if (canvas.width !== lastWidth) {
      if (lastWidth !== 0) texture.dispose();
      lastWidth = canvas.width;
    }
    texture.needsUpdate = true;
    sprite.scale.set((alto * canvas.width) / canvas.height, alto, 1);
  };
  sprite.setText(text);
  return sprite;
}

export function disposeLabel(sprite) {
  sprite.material.map.dispose();
  sprite.material.dispose();
}
