import * as THREE from "three";
import { addRim, createHeartInstance } from "./heartModel.js";

const CAMERA_POSE = { position: [2, 0.5, 11], target: [2, 0, 0] };
const PULSE_DECAY = 6; // 1/s, rapidez con que el latido vuelve al reposo
const PULSE_GAIN = 0.22;
const FLASH_SECONDS = 0.7; // tiempo que tarda el destello en recorrer el cable

// Silueta del torso (radio por altura): cintura, pecho, hombros y cuello.
const TORSO_PROFILE = [
  [1.5, -2.9],
  [1.65, -2.0],
  [1.8, -0.8],
  [2.1, 0.6],
  [2.6, 1.6],
  [2.95, 2.1],
  [2.8, 2.45],
  [1.6, 2.75],
  [0.6, 3.0],
];
const TORSO_DEPTH = 0.8; // aplana el torso en z (pecho menos profundo que ancho)
const HUB = new THREE.Vector3(0, -3.5, 1.1); // punto comun donde llegan los cables

const ELECTRODES = [
  { id: "RA", label: "Brazo derecho (RA)", color: 0xffd166, x: -1.9, y: 1.6 },
  { id: "LA", label: "Brazo izquierdo (LA)", color: 0x4dc3ff, x: 1.9, y: 1.6 },
  { id: "LL", label: "Pierna izquierda (LL)", color: 0x7bd88f, x: 1.2, y: -2.2 },
  { id: "RL", label: "Pierna derecha (RL, tierra)", color: 0xc792ea, x: -1.2, y: -2.2 },
];

function hex(c) {
  return `#${c.toString(16).padStart(6, "0")}`;
}

function torsoRadiusAt(y) {
  for (let i = 1; i < TORSO_PROFILE.length; i++) {
    const [r0, y0] = TORSO_PROFILE[i - 1];
    const [r1, y1] = TORSO_PROFILE[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return TORSO_PROFILE[TORSO_PROFILE.length - 1][0];
}

// Punto sobre la superficie frontal del torso (elipse de semiejes r y r*TORSO_DEPTH).
function chestPoint(x, y) {
  const r = torsoRadiusAt(y);
  return new THREE.Vector3(x, y, TORSO_DEPTH * Math.sqrt(Math.max(r * r - x * x, 0)) + 0.03);
}

export function createHeartScene() {
  const object3d = new THREE.Scene();
  object3d.background = new THREE.Color(0x07090f);
  object3d.add(new THREE.AmbientLight(0xffffff, 0.5));
  const light = new THREE.DirectionalLight(0xffffff, 1.3);
  light.position.set(4, 6, 8);
  object3d.add(light);

  const group = new THREE.Group();
  group.position.x = 2.5;
  object3d.add(group);

  // Torso: silueta de revolucion translucida con borde brillante y malla tipo escaner.
  const torsoGeo = new THREE.LatheGeometry(
    TORSO_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    56,
  );
  const torso = new THREE.Group();
  torso.add(
    new THREE.Mesh(
      torsoGeo,
      addRim(
        new THREE.MeshStandardMaterial({
          color: 0x2a4a7a,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        0x4dc3ff,
        1.1,
        2.2,
      ),
    ),
    new THREE.Mesh(
      torsoGeo,
      new THREE.MeshBasicMaterial({
        color: 0x4dc3ff,
        wireframe: true,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
      }),
    ),
  );
  torso.scale.z = TORSO_DEPTH;
  group.add(torso);

  // Corazon de respaldo (primitivas): se muestra mientras carga el modelo o si falla.
  const fallback = new THREE.Group();
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x4a0a18 });
  const lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), heartMat);
  lobeL.position.set(-0.35, 0.3, 0);
  const lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), heartMat);
  lobeR.position.set(0.35, 0.3, 0);
  const apex = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 24), heartMat);
  apex.rotation.z = Math.PI;
  apex.position.set(0, -0.45, 0);
  fallback.add(lobeL, lobeR, apex);

  const heart = new THREE.Group();
  heart.position.set(0.5, 0.3, 0);
  heart.add(fallback);
  group.add(heart);

  let model = null; // { object, beat, dispose } cuando el .glb ya cargo
  createHeartInstance()
    .then((instance) => {
      model = instance;
      heart.remove(fallback);
      heart.add(model.object);
    })
    .catch((err) => {
      console.warn("No se pudo cargar models/heart.glb; se usa el corazon de primitivas.", err);
    });

  // Electrodos: disco con anillo, y un cable hasta el punto comun con destello.
  const flashes = [];
  const hubMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.35, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x1b2a44, emissive: 0x4dc3ff, emissiveIntensity: 0.25 }),
  );
  hubMesh.position.copy(HUB);
  group.add(hubMesh);

  for (const e of ELECTRODES) {
    const p = chestPoint(e.x, e.y);
    const tint = new THREE.MeshStandardMaterial({ color: e.color, emissive: e.color, emissiveIntensity: 0.4 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 24), tint);
    disc.rotation.x = Math.PI / 2;
    disc.position.copy(p);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.025, 8, 32),
      new THREE.MeshBasicMaterial({ color: e.color, transparent: true, opacity: 0.8 }),
    );
    ring.position.copy(p);
    group.add(disc, ring);

    // El cable cae desde el electrodo, sale del torso y converge en el punto comun.
    const mid = new THREE.Vector3((p.x + HUB.x) / 2, (p.y + HUB.y) / 2 - 0.2, Math.max(p.z, HUB.z) + 0.5);
    const curve = new THREE.CatmullRomCurve3([p.clone(), mid, HUB.clone()]);
    group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.028, 8, false),
        new THREE.MeshStandardMaterial({ color: e.color, emissive: e.color, emissiveIntensity: 0.35 }),
      ),
    );
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }),
    );
    group.add(spark);
    flashes.push({ curve, spark, t: 1 });
  }

  let ctx = null;
  let analysis = null;
  let clock = 0;
  let nextPeak = 0;
  let pulse = 0;

  function render() {
    if (!ctx) return;
    ctx.controlsEl.replaceChildren();
    const legend = document.createElement("div");
    legend.className = "legend";
    for (const e of ELECTRODES) {
      const item = document.createElement("div");
      item.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.backgroundColor = hex(e.color);
      const label = document.createElement("span");
      label.textContent = e.label;
      item.append(swatch, label);
      legend.appendChild(item);
    }
    ctx.controlsEl.appendChild(legend);
    ctx.statsEl.textContent = analysis
      ? `Registro ${analysis.name}: ${analysis.hrPeaks.toFixed(1)} lpm (el corazón late con los picos R detectados)`
      : "Cargando datos…";
  }

  function enter(newCtx) {
    ctx = newCtx;
    clock = 0;
    nextPeak = 0;
    render();
  }

  function exit() {
    ctx = null;
  }

  function setParams(params) {
    const next = params.analyses ? params.analyses[params.record.name] : null;
    if (next !== analysis) {
      analysis = next;
      clock = 0;
      nextPeak = 0;
      render();
    }
  }

  function update(dt) {
    if (analysis) {
      const times = analysis.peaks;
      const end = times[times.length - 1] / analysis.fs;
      clock += dt;
      if (clock > end) {
        clock = 0;
        nextPeak = 0;
      }
      while (nextPeak < times.length && times[nextPeak] / analysis.fs <= clock) {
        pulse = 1;
        for (const f of flashes) f.t = 0; // el destello sale del electrodo hacia el equipo
        nextPeak++;
      }
    }
    pulse = Math.max(0, pulse - PULSE_DECAY * dt);
    if (model) {
      model.beat(pulse);
    } else {
      heart.scale.setScalar(1 + PULSE_GAIN * pulse);
      heartMat.emissiveIntensity = 1 + 3 * pulse;
    }
    for (const f of flashes) {
      f.t = Math.min(1, f.t + dt / FLASH_SECONDS);
      f.curve.getPoint(f.t, f.spark.position);
      f.spark.material.opacity = f.t < 1 ? 1 - 0.4 * f.t : 0;
    }
  }

  return {
    id: "heart",
    title: "Escena 1 · El corazón y sus electrodos",
    text:
      "Cada vez que el corazón late, produce una pequeña señal eléctrica que se puede medir en la piel con parches llamados electrodos. Aquí el corazón se contrae justo cuando aparece un latido en un registro real. Gira el torso con el ratón y toca los ? para empezar por lo más básico.",
    object3d,
    hotspots: [
      { concept: "latido", position: [1.8, 0.9, 1.3] },
      { concept: "electrodo", position: [5.2, 2.2, 1.4] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update,
    setParams,
    getStats: () => null,
  };
}
