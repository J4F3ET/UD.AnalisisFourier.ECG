// Gestor de escenas: renderer, camara y OrbitControls compartidos, navegacion
// entre escenas con transicion de opacidad y reparto de parametros globales.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createHotspots } from "./hotspots.js";

const TRANSITION_MS = 250;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createSceneManager({
  canvas,
  titleEl,
  textEl,
  counterEl,
  controlsEl,
  statsEl,
  prevBtn,
  nextBtn,
  actions,
}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;

  const hotspots = createHotspots({ canvas, camera });

  const scenes = [];
  let currentIndex = -1;
  let isTransitioning = false;
  let pendingIndex = null;
  let lastParams = null;

  function current() {
    return currentIndex >= 0 ? scenes[currentIndex] : null;
  }

  function add(scene) {
    hotspots.attach(scene);
    scenes.push(scene);
    if (lastParams) scene.setParams(lastParams);
  }

  function updateNavButtons(index) {
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) nextBtn.disabled = index === scenes.length - 1;
  }

  function activate(index) {
    const scene = scenes[index];
    const prevScene = current();
    if (prevScene) prevScene.exit();
    if (controlsEl) controlsEl.replaceChildren();

    currentIndex = index;
    if (titleEl) titleEl.textContent = scene.title;
    if (textEl) textEl.textContent = scene.text;
    if (counterEl) counterEl.textContent = `${index + 1} / ${scenes.length}`;

    camera.position.set(...scene.cameraPose.position);
    controls.target.set(...scene.cameraPose.target);

    hotspots.setScene(scene);
    scene.enter({ controlsEl, statsEl, actions, camera, controls });
    updateNavButtons(index);
  }

  async function go(index) {
    const clamped = Math.max(0, Math.min(scenes.length - 1, index));
    if (clamped === currentIndex) return;

    if (isTransitioning) {
      pendingIndex = clamped;
      return;
    }

    isTransitioning = true;
    let target = clamped;
    if (canvas) canvas.classList.add("fading");
    await sleep(TRANSITION_MS);

    if (pendingIndex !== null) {
      target = pendingIndex;
      pendingIndex = null;
    }

    if (target !== currentIndex) activate(target);
    if (canvas) canvas.classList.remove("fading");
    isTransitioning = false;

    if (pendingIndex !== null) {
      const next = pendingIndex;
      pendingIndex = null;
      go(next);
    }
  }

  function start(index = 0) {
    if (scenes.length === 0) return;
    activate(Math.max(0, Math.min(scenes.length - 1, index)));
  }

  function next() {
    go(currentIndex + 1);
  }

  function prev() {
    go(currentIndex - 1);
  }

  function broadcast(params) {
    lastParams = params;
    for (const scene of scenes) scene.setParams(params);
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  function handleKeydown(event) {
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (event.key === "ArrowRight") next();
    else if (event.key === "ArrowLeft") prev();
  }
  window.addEventListener("keydown", handleKeydown);

  if (prevBtn) prevBtn.addEventListener("click", prev);
  if (nextBtn) nextBtn.addEventListener("click", next);

  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1);
    const scene = current();
    if (scene) scene.update(dt);
    hotspots.update(dt);
    controls.update();
    if (scene) renderer.render(scene.object3d, camera);
  });

  return { renderer, camera, controls, add, start, go, next, prev, current, broadcast };
}
