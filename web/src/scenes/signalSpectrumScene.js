// Escena base: ECG en el dominio del tiempo (arriba) y su espectro en 3D (abajo).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { amplitudeSpectrum } from "../dsp/fft.js";

const WINDOW_SECONDS = 8;
const MAX_FREQ = 100; // Hz mostrados en el espectro
const WIDTH = 12; // ancho en unidades de escena
const SPECTRUM_INTERVAL = 0.1; // s entre recalculos del espectro

export function createSignalSpectrumScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090f);
  scene.fog = new THREE.Fog(0x07090f, 18, 40);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 3, 16);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.target.set(0, 0.5, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const light = new THREE.DirectionalLight(0xffffff, 1.2);
  light.position.set(5, 10, 8);
  scene.add(light);

  const grid = new THREE.GridHelper(WIDTH, 24, 0x2a3350, 0x161b2b);
  grid.position.y = -2;
  scene.add(grid);

  // --- Senal en el tiempo ---
  const signalGroup = new THREE.Group();
  signalGroup.position.set(0, 2.5, 0);
  scene.add(signalGroup);
  let signalLine = null;

  // --- Espectro: una barra por bin ---
  const spectrumGroup = new THREE.Group();
  spectrumGroup.position.set(0, -2, 2);
  scene.add(spectrumGroup);
  let bars = null;
  let barCount = 0;

  const marker = makeMarker();
  spectrumGroup.add(marker);

  let data = null;
  let powerline = false;
  let elapsed = 0;
  let sinceSpectrum = SPECTRUM_INTERVAL;
  let onStats = () => {};

  function setRecord(record) {
    data = record;
    elapsed = 0;
    const windowSamples = Math.floor(WINDOW_SECONDS * record.fs);

    if (signalLine) signalGroup.remove(signalLine);
    const positions = new Float32Array(windowSamples * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    signalLine = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xff4d6d }));
    signalGroup.add(signalLine);

    const { freqs } = amplitudeSpectrum(new Float64Array(windowSamples), record.fs);
    barCount = freqs.findIndex((f) => f > MAX_FREQ);
    if (bars) spectrumGroup.remove(bars);
    const barWidth = (WIDTH / barCount) * 0.8;
    bars = new THREE.InstancedMesh(
      new THREE.BoxGeometry(barWidth, 1, barWidth * 4),
      new THREE.MeshStandardMaterial({ color: 0x4dc3ff, emissive: 0x0a3a5c }),
      barCount,
    );
    spectrumGroup.add(bars);
    marker.position.x = freqToX(60);
  }

  function setPowerline(enabled) {
    powerline = enabled;
  }

  function currentWindow() {
    const fs = data.fs;
    const windowSamples = Math.floor(WINDOW_SECONDS * fs);
    const maxStart = data.samples.length - windowSamples;
    const start = Math.floor(elapsed * fs) % maxStart;
    const out = new Float64Array(windowSamples);
    let mean = 0;
    for (let i = 0; i < windowSamples; i++) {
      let v = data.samples[start + i];
      if (powerline) v += 0.3 * Math.sin((2 * Math.PI * 60 * (start + i)) / fs);
      out[i] = v;
      mean += v;
    }
    mean /= windowSamples;
    for (let i = 0; i < windowSamples; i++) out[i] -= mean; // quitar componente DC
    return out;
  }

  function updateSignal(window) {
    const pos = signalLine.geometry.attributes.position;
    for (let i = 0; i < window.length; i++) {
      pos.setXYZ(i, (i / (window.length - 1) - 0.5) * WIDTH, window[i] * 1.5, 0);
    }
    pos.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();
  function updateSpectrum(window) {
    const { freqs, amps, resolution } = amplitudeSpectrum(window, data.fs);
    let max = 1e-9;
    let peak = 1;
    for (let k = 1; k < barCount; k++) {
      if (amps[k] > max) {
        max = amps[k];
        peak = k;
      }
    }
    for (let k = 0; k < barCount; k++) {
      const h = Math.max((amps[k] / max) * 4, 0.001);
      dummy.position.set(freqToX(freqs[k]), h / 2, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      bars.setMatrixAt(k, dummy.matrix);
    }
    bars.instanceMatrix.needsUpdate = true;
    onStats({ peakHz: freqs[peak], resolution });
  }

  function freqToX(f) {
    return (f / MAX_FREQ - 0.5) * WIDTH;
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

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (data) {
      elapsed += dt;
      sinceSpectrum += dt;
      const win = currentWindow();
      updateSignal(win);
      if (sinceSpectrum >= SPECTRUM_INTERVAL) {
        updateSpectrum(win);
        sinceSpectrum = 0;
      }
    }
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    setRecord,
    setPowerline,
    onStats: (fn) => (onStats = fn),
  };
}

function makeMarker() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 4.5, 0),
  ]);
  return new THREE.Line(
    geometry,
    new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.15, gapSize: 0.1 }),
  ).computeLineDistances();
}
