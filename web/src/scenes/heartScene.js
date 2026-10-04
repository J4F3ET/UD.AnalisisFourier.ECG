import * as THREE from "three";

const CAMERA_POSE = { position: [2, 0.5, 11], target: [2, 0, 0] };
const PULSE_DECAY = 6; // 1/s, rapidez con que el latido vuelve al reposo
const PULSE_GAIN = 0.22;

const ELECTRODES = [
  { id: "RA", label: "Brazo derecho (RA)", color: 0xffd166, pos: [-1.9, 1.6, 0.9] },
  { id: "LA", label: "Brazo izquierdo (LA)", color: 0x4dc3ff, pos: [1.9, 1.6, 0.9] },
  { id: "LL", label: "Pierna izquierda (LL)", color: 0x7bd88f, pos: [1.2, -2.2, 0.9] },
  { id: "RL", label: "Pierna derecha (RL, tierra)", color: 0xc792ea, pos: [-1.2, -2.2, 0.9] },
];

function hex(c) {
  return `#${c.toString(16).padStart(6, "0")}`;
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

  // Torso: capsula translucida hecha con primitivas.
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(2.2, 2.6, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x3a4a6b, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  group.add(torso);

  // Corazon: dos lobulos y un apice.
  const heart = new THREE.Group();
  heart.position.set(0.5, 0.3, 0);
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x4a0a18 });
  const lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), heartMat);
  lobeL.position.set(-0.35, 0.3, 0);
  const lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), heartMat);
  lobeR.position.set(0.35, 0.3, 0);
  const apex = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 24), heartMat);
  apex.rotation.z = Math.PI;
  apex.position.set(0, -0.45, 0);
  heart.add(lobeL, lobeR, apex);
  group.add(heart);

  for (const e of ELECTRODES) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: e.color, emissive: e.color, emissiveIntensity: 0.4 }),
    );
    m.rotation.x = Math.PI / 2;
    m.position.set(...e.pos);
    group.add(m);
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
        nextPeak++;
      }
    }
    pulse = Math.max(0, pulse - PULSE_DECAY * dt);
    heart.scale.setScalar(1 + PULSE_GAIN * pulse);
    heartMat.emissiveIntensity = 1 + 3 * pulse;
  }

  return {
    id: "heart",
    title: "Escena 1 · El corazón y sus electrodos",
    text:
      "Cada vez que el corazón late, produce una pequeña señal eléctrica que se puede medir en la piel con parches llamados electrodos. Aquí el corazón se contrae justo cuando aparece un latido en un registro real. Gira el torso con el ratón y toca los ? para empezar por lo más básico.",
    object3d,
    hotspots: [
    { concept: "latido", position: [3.0, 2.0, 0.6] },
    { concept: "electrodo", position: [5.0, 2.2, 1.0] },
    ],
    cameraPose: CAMERA_POSE,
    enter,
    exit,
    update,
    setParams,
    getStats: () => null,
  };
}
