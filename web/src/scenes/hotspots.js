// Etiquetas flotantes "?" dentro de la escena 3D. Al hacer clic abren una tarjeta
// anclada a ese punto con la explicacion simple de un concepto y enlaces a sus
// requisitos (para ir bajando hasta lo basico) y a lo que viene despues.
import * as THREE from "three";
import { CONCEPTS, leadsTo, learningPath } from "../concepts.js";

const BADGE_SIZE = 0.7;
const HALO_SCALE = 2; // diametro del halo respecto del badge
const CLICK_SLOP_PX = 5;

function makeBadgeTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext("2d");
  c.beginPath();
  c.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
  c.fillStyle = "#ffd166";
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = "#07090f";
  c.stroke();
  c.fillStyle = "#07090f";
  c.font = "bold 80px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("?", size / 2, size / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Halo suave (degradado radial amarillo) detras del badge; solo decorativo.
function makeHaloTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext("2d");
  const g = c.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255, 209, 102, 0.4)");
  g.addColorStop(0.5, "rgba(255, 209, 102, 0.13)");
  g.addColorStop(1, "rgba(255, 209, 102, 0)");
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createHotspots({ canvas, camera, host = document.body }) {
  const texture = makeBadgeTexture();
  const haloTexture = makeHaloTexture();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  const card = document.createElement("div");
  card.className = "concept-card";
  card.hidden = true;
  host.appendChild(card);

  let sprites = [];
  let anchor = null; // THREE.Vector3 del badge abierto
  let history = [];
  let down = null;
  let time = 0;

  function close() {
    card.hidden = true;
    anchor = null;
    history = [];
  }

  function chip(id, extraClass) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `concept-chip ${extraClass}`;
    b.textContent = CONCEPTS[id].title;
    b.addEventListener("click", () => show(id, true));
    return b;
  }

  function section(label, ids, extraClass) {
    if (ids.length === 0) return null;
    const wrap = document.createElement("div");
    wrap.className = "concept-section";
    const caption = document.createElement("div");
    caption.className = "concept-label";
    caption.textContent = label;
    const row = document.createElement("div");
    row.className = "concept-chips";
    for (const id of ids) row.appendChild(chip(id, extraClass));
    wrap.append(caption, row);
    return wrap;
  }

  function show(id, push) {
    if (push && card.dataset.id) history.push(card.dataset.id);
    card.dataset.id = id;
    const concept = CONCEPTS[id];

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "concept-close";
    closeBtn.setAttribute("aria-label", "Cerrar");
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", close);

    const title = document.createElement("h3");
    title.textContent = concept.title;
    const text = document.createElement("p");
    text.textContent = concept.simple;

    const parts = [closeBtn];
    if (history.length > 0) {
      const back = document.createElement("button");
      back.type = "button";
      back.className = "concept-back";
      back.textContent = "← Volver";
      back.addEventListener("click", () => {
        const prev = history.pop();
        show(prev, false);
      });
      parts.push(back);
    }
    parts.push(title, text);

    const path = learningPath(id);
    const basics = path.length > 1 ? `Ruta: ${path.map((k) => CONCEPTS[k].title).join(" → ")}` : null;
    const req = section("Antes de esto, entiende:", concept.requires, "req");
    const next = section("Esto te lleva a:", leadsTo(id), "next");
    if (req) parts.push(req);
    if (next) parts.push(next);
    if (basics) {
      const route = document.createElement("div");
      route.className = "concept-route";
      route.textContent = basics;
      parts.push(route);
    }
    card.replaceChildren(...parts);
    card.hidden = false;
  }

  // Crea los badges de una escena dentro de su object3d.
  function attach(scene) {
    if (!scene.hotspots || scene.hotspotSprites) return;
    scene.hotspotSprites = scene.hotspots.map((h) => {
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(BADGE_SIZE, BADGE_SIZE, 1);
      sprite.position.set(...h.position);
      sprite.renderOrder = 20;
      sprite.userData.concept = h.concept;
      sprite.userData.base = BADGE_SIZE;
      // El halo es hijo del badge (hereda posicion y pulso); el raycast no lo ve
      // porque pick() no recorre hijos.
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTexture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      halo.scale.set(HALO_SCALE, HALO_SCALE, 1);
      halo.renderOrder = 19;
      sprite.add(halo);
      scene.object3d.add(sprite);
      return sprite;
    });
  }

  function setScene(scene) {
    close();
    sprites = scene && scene.hotspotSprites ? scene.hotspotSprites : [];
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(sprites, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > CLICK_SLOP_PX) return; // fue un arrastre de camara
    const hit = pick(e);
    if (hit) {
      anchor = hit.position;
      history = [];
      card.dataset.id = "";
      show(hit.userData.concept, false);
    } else {
      close();
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    canvas.style.cursor = down ? "" : pick(e) ? "pointer" : "";
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  function update(dt) {
    time += dt;
    for (const s of sprites) {
      const pulse = 1 + 0.08 * Math.sin(time * 3 + s.position.x);
      s.scale.setScalar(s.userData.base * pulse);
    }
    if (card.hidden || !anchor) return;
    const rect = canvas.getBoundingClientRect();
    tmp.copy(anchor);
    tmp.project(camera);
    const x = rect.left + ((tmp.x + 1) / 2) * rect.width;
    const y = rect.top + ((1 - tmp.y) / 2) * rect.height;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const left = Math.min(Math.max(x + 18, 8), window.innerWidth - w - 8);
    const top = Math.min(Math.max(y - h / 2, 8), window.innerHeight - h - 8);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  return { attach, setScene, update, close };
}
