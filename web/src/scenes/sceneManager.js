// Gestor de escenas: renderer, camara y OrbitControls compartidos, navegacion
// entre escenas con transicion de opacidad y reparto de parametros globales.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createHotspots } from "./hotspots.js";
import { setFatLineResolution } from "./visualKit.js";

const TRANSITION_MS = 250;
// Umbral alto: solo brillan lo emisivo y las lineas de senal (color HDR), no el fondo ni el texto.
const BLOOM = { strength: 0.55, radius: 0.45, threshold: 0.85 };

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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Entorno generado una sola vez y compartido por las escenas activas.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnvironment = new RoomEnvironment();
  const environment = pmrem.fromScene(roomEnvironment, 0.04).texture;
  roomEnvironment.dispose();
  pmrem.dispose();

  // Calidad: "alta" (bloom, pixel ratio hasta 2) o "baja" (render directo, pixel ratio 1).
  let quality = new URLSearchParams(window.location.search).get("calidad") === "baja" ? "baja" : "alta";
  const pixelRatioFor = () => (quality === "baja" ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setPixelRatio(pixelRatioFor());

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(new THREE.Scene(), null);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  renderPass.camera = camera;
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
    scene.object3d.environment = environment;
    renderPass.scene = scene.object3d;
    if (titleEl) titleEl.textContent = scene.title;
    if (textEl) textEl.textContent = scene.text;
    if (counterEl) counterEl.textContent = `${index + 1} / ${scenes.length}`;

    camera.position.set(...scene.cameraPose.position);
    controls.target.set(...scene.cameraPose.target);
    applyMobileFraming(canvas.clientWidth, canvas.clientHeight);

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


  // Celular en vertical: se conserva el ancho visible de una pantalla 16:10
  // abriendo el campo vertical (si no, la escena se recorta a los lados) y, como el
  // panel va abajo, se sube la vista. Las escenas que en escritorio dejan el
  // contenido corrido a la derecha por el panel lateral declaran mobileShift (NDC)
  // para recentrarlo.
  const MOBILE_MAX_WIDTH = 760;
  const REF_ASPECT = 1.6;
  const BASE_FOV = 45;
  function applyMobileFraming(w, h) {
    const aspect = w / h;
    camera.fov =
      aspect >= REF_ASPECT
        ? BASE_FOV
        : Math.min(120, (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * (REF_ASPECT / aspect)) * 180) / Math.PI);
    if (w <= MOBILE_MAX_WIDTH) {
      const shift = current()?.mobileShift ?? 0;
      camera.setViewOffset(w, h, (shift * w) / 2, 0.08 * h, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setPixelRatio(pixelRatioFor());
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pixelRatioFor());
    composer.setSize(w, h);
    camera.aspect = w / h;
    applyMobileFraming(w, h);
    camera.updateProjectionMatrix();
    setFatLineResolution(w, h);
  }
  window.addEventListener("resize", resize);
  resize();

  function setQuality(level) {
    quality = level === "baja" ? "baja" : "alta";
    resize();
  }

  function renderFrame() {
    const scene = current();
    if (!scene) return;
    if (quality === "baja") {
      renderer.render(scene.object3d, camera);
    } else {
      renderPass.scene = scene.object3d;
      composer.render();
    }
  }

  function handleKeydown(event) {
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (event.key === "ArrowRight") next();
    else if (event.key === "ArrowLeft") prev();
    else if (event.key === "b" || event.key === "B") setQuality(quality === "baja" ? "alta" : "baja");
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
    renderFrame();
  });

  return {
    renderer,
    camera,
    controls,
    add,
    start,
    go,
    next,
    prev,
    current,
    broadcast,
    setQuality,
    getQuality: () => quality,
    renderFrame,
  };
}
