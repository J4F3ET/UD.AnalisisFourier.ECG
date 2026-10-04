// Kit visual compartido: paleta, escena base, lineas gruesas y etiquetas nitidas.
// Sin estado global salvo el registro de materiales de linea gruesa (ver abajo).
import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

export const PALETTE = {
  background: 0x07090f,
  signal: 0xff4d6d,
  spectrum: 0x4dc3ff,
  yellow: 0xffd166,
  green: 0x7bd88f,
  violet: 0xc792ea,
  gray: 0x5a6275,
  gridMajor: 0x2a3350,
  gridMinor: 0x161b2b,
};

export function cssColor(hex) {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

// ---------------------------------------------------------------------------
// Escena base
// ---------------------------------------------------------------------------

export function createBaseScene({
  background = PALETTE.background,
  fogNear = 18,
  fogFar = 40,
  grid = true,
  gridSize = 12,
  gridDivisions = 24,
  gridY = -2,
} = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.fog = new THREE.Fog(background, fogNear, fogFar);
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
// Lineas gruesas (Line2). El ancho se da en pixeles CSS.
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
export function makeFatLine(n, color, { width = 3, opacity = 1, glow = 1 } = {}) {
  const geometry = new LineGeometry();
  geometry.setPositions(new Float32Array(n * 3));
  const material = new LineMaterial({
    color,
    linewidth: width,
    transparent: opacity < 1,
    opacity,
    worldUnits: false,
  });
  if (glow !== 1) material.color.multiplyScalar(glow);
  material.resolution.copy(fatResolution);
  fatMaterials.add(material);

  const line = new Line2(geometry, material);
  // Los buffers se reescriben cada frame y no se recalcula la esfera envolvente.
  line.frustumCulled = false;
  line.userData.pointCount = n;
  line.userData.scratch = new Float32Array(n * 3);
  return line;
}

// positions: Float32Array/Array plano xyz de n*3, o una funcion fill(buffer)
// que escribe xyz plano en un buffer reutilizable de n*3.
// LineGeometry.setPositions recrea buffers; aqui se reescribe in situ el buffer
// intercalado (pares inicio/fin de cada segmento) y solo se sube a la GPU.
export function updateFatLine(line, positions) {
  const n = line.userData.pointCount;
  let src = positions;
  if (typeof positions === "function") {
    src = line.userData.scratch;
    positions(src);
  }
  const interleaved = line.geometry.attributes.instanceStart.data;
  const dst = interleaved.array;
  for (let i = 0, o = 0; i < n - 1; i++, o += 6) {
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

export function disposeFatLine(line) {
  fatMaterials.delete(line.material);
  line.geometry.dispose();
  line.material.dispose();
}

// ---------------------------------------------------------------------------
// Etiquetas de texto nitidas (sprite con canvas a 2x y ancho medido)
// ---------------------------------------------------------------------------

const LABEL_FONT_PX = 56; // 28 px logicos a 2x
const LABEL_CANVAS_H = 128; // 64 px logicos a 2x
const LABEL_PAD_X = 24;

function drawLabel(canvas, text, color, font) {
  const ctx = canvas.getContext("2d");
  ctx.font = `${LABEL_FONT_PX}px ${font}`;
  const width = Math.ceil(ctx.measureText(text).width) + LABEL_PAD_X * 2;
  // Cambiar el tamano del canvas reinicia el contexto: la fuente se fija de nuevo.
  canvas.width = Math.max(width, 2);
  canvas.height = LABEL_CANVAS_H;
  ctx.font = `${LABEL_FONT_PX}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 6;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
}

// alto: alto del sprite en unidades de escena (el ancho sale del texto medido).
// Devuelve un THREE.Sprite con sprite.setText(texto) para cambiar el contenido.
export function makeLabel(
  text,
  { color = 0xffffff, alto = 0.75, font = "sans-serif", renderOrder = 10, depthTest = false } = {},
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
  sprite.setText = (next) => {
    drawLabel(canvas, next, css, font);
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
