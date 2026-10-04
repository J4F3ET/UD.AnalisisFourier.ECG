import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Modelo anatomico: NIH 3D 3DPX-022787 "Human Heart 3D Model" (Sourav Pan, CC0).
const MODEL_URL = `${import.meta.env.BASE_URL}models/heart.glb`;
const TARGET_SIZE = 3.0; // lado mayor del modelo, en unidades de escena

let cached = null;

// Carga unica: todas las escenas comparten la misma promesa y la misma geometria.
export function loadHeartModel() {
  if (!cached) {
    cached = new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (o.isMesh) {
          // El .glb no trae normales: sin ellas la iluminacion sale negra.
          o.geometry.computeVertexNormals();
        }
      });
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const k = TARGET_SIZE / Math.max(size.x, size.y, size.z);
      root.position.sub(center);
      const pivot = new THREE.Group();
      pivot.add(root);
      pivot.scale.setScalar(k);
      return pivot;
    });
    cached.catch(() => {
      cached = null; // permite reintentar si fallo la red
    });
  }
  return cached;
}

// Borde brillante (fresnel): suma color donde la superficie mira de canto.
export function addRim(mat, color, strength = 0.9, power = 2.5) {
  const c = new THREE.Color(color);
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float rim = pow(1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))), ${power.toFixed(2)});
       outgoingLight += vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * rim * ${strength.toFixed(2)};
       #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => `rim-${c.getHexString()}-${strength}-${power}`;
  return mat;
}

// Material holografico: emisivo rojo y borde brillante sobre la textura.
function makeHoloMaterial(map) {
  return addRim(
    new THREE.MeshStandardMaterial({
      color: 0xff5a6e,
      map,
      emissive: 0xff1f3d,
      emissiveMap: map,
      emissiveIntensity: 0.5,
      roughness: 0.55,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
    }),
    0xff5a73,
  );
}

// Devuelve un clon listo para usar: { object, beat(pulse 0..1), restEmissive }.
// Los materiales son propios de cada clon (la geometria se comparte).
export async function createHeartInstance() {
  const template = await loadHeartModel();
  const object = template.clone(true);
  const materials = [];
  object.traverse((o) => {
    if (o.isMesh) {
      const src = o.material;
      const mat = makeHoloMaterial(src.map || null);
      o.material = mat;
      materials.push(mat);
    }
  });
  const baseScale = object.scale.clone();
  return {
    object,
    // pulse: 1 en el pico R, decae a 0. El corazon se acorta y se ensancha.
    beat(pulse) {
      object.scale.set(
        baseScale.x * (1 + 0.1 * pulse),
        baseScale.y * (1 - 0.08 * pulse),
        baseScale.z * (1 + 0.1 * pulse),
      );
      for (const m of materials) m.emissiveIntensity = 0.5 + 2.2 * pulse;
    },
    dispose() {
      for (const m of materials) m.dispose();
    },
  };
}
