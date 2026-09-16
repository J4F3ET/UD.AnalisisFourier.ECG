# Fase 4 · Sistema de escenas y conexión de ruido y filtros (F3-1, F3-3, F3-4, F3-5)

**Plan maestro:** `plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md`, sección "Phase 4".
**Estado inicial:** commit `5547dc5` (Fases 1–3 aceptadas). `cd web && npm test` → 42/42.
**Alcance:** la app web. **No se toca `web/src/dsp/`**: todo el DSP ya está probado.

## Notas heredadas (obligatorias)

- **Filtrar el registro completo** (108000 muestras) una vez por cada cambio de controles; la escena solo **muestra** ventanas de 8 s. Nunca se filtra la ventana.
- **No mostrar el primer ni el último segundo** de ninguna señal: la ventana visible arranca en `≥ fs` y termina en `≤ len − fs` (artefacto de borde del relleno por reflejo, hasta 0.43).
- Filtrar tarda 24–40 ms → **sin Web Worker** (condición del maestro: solo si tardaba más de 100 ms).
- La escena 5 (diagnóstico) y la escena 1 (corazón) **no** son de esta fase.

## Hallazgo del prototipo que ajusta un criterio del maestro

El maestro pide: "con el filtro de 60 Hz, el pico vuelve a ≈1.2 Hz". Medí 29 ventanas de 8 s del registro 100 (Hann, media restada, pico en f ≥ 0.5 Hz):
- **Con 60 Hz a 0.3 mV, sin filtro:** el pico está en 60.03 Hz en **29 de 29** ventanas. ✓
- **Con notch:** el pico está en 1.23 Hz en 16 de 29 y en **4.9–6.3 Hz en las otras 13**. Esas son las armónicas del QRS, que en muchos latidos pesan más que la fundamental.

Por eso el criterio se verifica con dos números que sí son estables. Ambos se muestran en el panel:
1. **Amplitud en 59–61 Hz** (máximo del espectro de la ventana): cae más de 95 % al activar el notch.
2. **Pico en 0.7–3 Hz** (banda de frecuencia cardiaca): ≈1.23 Hz en el registro 100.

El "pico dominante" global también se muestra y **debe dejar de estar en 60 Hz** (< 45 Hz). Es un buen momento para la exposición: "la fundamental no siempre es la barra más alta; el QRS tiene armónicas".

SNR con referencia filtrada (lo que calcula `buildSignal`), prototipo:
- Registro 100: 60 Hz + notch da 4.67 → 37.52 dB; `bw` + pasa altas da −11.01 → 12.15 dB.
- Registro 208: 7.02 → 39.85 dB y −2.15 → 20.24 dB.

---

## 1. Arquitectura

```
main.js ──► pipeline.js (buildSignal, createDataStore)        [puro, sin three]
   │
   ├──► scenes/sceneManager.js (renderer, cámara, OrbitControls, navegación, panel, transición)
   │
   └──► scenes/noiseScene.js ──┐
        scenes/spectrumScene.js ├──► scenes/signalSpectrumScene.js (vista reutilizable: señal + espectro + bandas)
        scenes/filtersScene.js ─┘
```

Flujo de datos:
1. Una acción de un control (por ejemplo `actions.setGain("bw", 0.4)`) cambia `state.controls` en `main.js`.
2. `main.js` agenda **una** reconstrucción por frame (`requestAnimationFrame`).
3. La reconstrucción es `buildSignal(record, noises, controls, cache)`.
4. Su resultado se reparte con `manager.broadcast(params)`, que llama a `setParams(params)` en **todas** las escenas.

El estado (registro, ganancias y filtros) es **global y persiste entre escenas**.

---

## 2. Contratos (los dos builders programan contra esto)

### 2.1 `web/src/pipeline.js` (sin dependencias de three ni del DOM)

```js
export const NOISE_NAMES = ["bw", "ma", "em"];
export const GAIN_LIMITS = { bw: 1, ma: 1, em: 1, powerline: 0.5 };   // máximo de cada deslizador
export function defaultControls()
  // → { gains: { bw: 0, ma: 0, em: 0, powerline: 0 }, filters: { notch: false, highpass: false, lowpass: false } }
export function activeGain(filters)
  // → null si no hay filtros activos; si no, combine(...) de notch(), highpass() y lowpass() (parámetros por defecto de filters.js) en ese orden
export function buildSignal(record, noises, controls, cache = new Map())
  // record: { name, fs, samples }   noises: { bw, ma, em } (arreglos de muestras)
  // → { fs, noisy: Float64Array, filtered: Float64Array, snr: { before, after }, filtersActive: boolean }
export function createDataStore(baseUrl, fetchFn = globalThis.fetch)
  // → { loadRecord(name) → Promise<record JSON>, loadNoises() → Promise<{ bw, ma, em }> (arreglos .samples) }
```

Reglas de `buildSignal`:
- `noisy = mixSignal(record.samples, noises, controls.gains, record.fs)`.
- `gain = activeGain(controls.filters)`.
- **Sin filtros:** `filtered = noisy` (el mismo objeto), `reference = record.samples` y `filtersActive = false`.
- **Con filtros:**
  - `filtered = spectralFilter(noisy, fs, gain)`.
  - `reference = spectralFilter(record.samples, fs, gain)`, **cacheada** en `cache` con la clave `` `${record.name}|${+notch}${+highpass}${+lowpass}` ``. Es la referencia justa de la Fase 2.
- `snr.before = snrDb(reference, noisy)` y `snr.after = snrDb(reference, filtered)`. Si no hay ruido ni filtros, ambas son `Infinity`.
- No modifica `record`, `noises` ni `controls`.

Reglas de `createDataStore`:
- Cachea las promesas por nombre, así que `fetchFn` se llama **una sola vez** por archivo.
- La URL es `` `${baseUrl}data/${name}.json` ``.
- `loadNoises()` carga `noise_bw`, `noise_ma` y `noise_em` en paralelo.
- Si `!res.ok`, lanza `Error("No se encontró data/<name>.json. Ejecuta data/export_records.py")`.

### 2.2 Objeto escena (lo implementa builder_2 y lo consume builder_1)

Cada archivo de escena exporta una fábrica `createXxxScene()` sin argumentos que devuelve:

```js
{
  id: "noise" | "spectrum" | "filters",
  title: string,              // p. ej. "Escena 2 · La señal con ruido"
  text: string,               // 2–4 frases explicativas, texto plano (se asigna con textContent)
  object3d: THREE.Scene,      // escena propia: fondo, niebla, luces, grid y la vista
  cameraPose: { position: [x, y, z], target: [x, y, z] },
  enter(ctx),                 // ctx definido en 2.3; crea sus controles DOM dentro de ctx.controlsEl
  exit(),                     // quita listeners propios; el manager vacía controlsEl
  update(dt),                 // se llama cada frame solo en la escena activa
  setParams(params),          // params definido en 2.4; se puede llamar antes de enter y muchas veces
  getStats(),                 // → último objeto de estadísticas (2.5) o null
}
```

### 2.3 `web/src/scenes/sceneManager.js` (builder_1)

```js
export function createSceneManager({
  canvas, titleEl, textEl, counterEl, controlsEl, statsEl, prevBtn, nextBtn, actions,
}) → { renderer, camera, controls, add(scene), start(index = 0), go(index), next(), prev(), current(), broadcast(params) }
```

- **Recursos compartidos:**
  - `THREE.WebGLRenderer({ canvas, antialias: true })` con `setPixelRatio(min(devicePixelRatio, 2))`.
  - `PerspectiveCamera(45, aspect, 0.1, 100)`.
  - `OrbitControls` con `enableDamping`.
  - Redimensionado con el mismo patrón que la escena base.
- **Bucle:** `renderer.setAnimationLoop`, con `dt = min(clock.getDelta(), 0.1)`. Llama a `current.update(dt)`, luego `controls.update()` y después `renderer.render(current.object3d, camera)`.
- **`go(index)`:**
  1. Recorta el índice al rango válido; si ya es la escena actual, no hace nada.
  2. Transición: añade la clase `fading` al canvas y espera **250 ms**. Durante la transición, las pulsaciones extra se ignoran, salvo la última pedida.
  3. `current.exit()` y `controlsEl.replaceChildren()`.
  4. `titleEl.textContent = title`, `textEl.textContent = text` y `counterEl.textContent = "2 / 3"` (posición 1-based / total).
  5. Aplica `cameraPose` (posición y `controls.target`).
  6. `scene.enter(ctx)` con `ctx = { controlsEl, statsEl, actions }`.
  7. `prevBtn.disabled` en la primera escena y `nextBtn.disabled` en la última; quita `fading`.
- **Teclado:** `ArrowRight` → `next()` y `ArrowLeft` → `prev()`, **excepto** si `event.target` es `input`, `select` o `textarea`, para no romper los deslizadores.
- **`broadcast(params)`:** guarda los últimos `params` y llama a `setParams` en todas las escenas. `add(scene)` hace `setParams` con los últimos `params` si ya existían.

### 2.4 `params` (lo produce `main.js`)

```js
{ record: { name, description, fs }, controls, noisy, filtered, snr, filtersActive }
```

### 2.5 Estadísticas de la vista y de las escenas

La vista (2.6) calcula cada 0.1 s, sobre la **ventana visible** de la señal principal (media restada y Hann), este objeto:

```js
{ peakHz, peakAmp, hrPeakHz, amp60, resolution, segmentStartSec }
```
- `peakHz` y `peakAmp`: máximo con `0.5 ≤ f ≤ 100`.
- `hrPeakHz`: máximo con `0.7 ≤ f ≤ 3`.
- `amp60`: máxima amplitud con `59 ≤ f ≤ 61`.

Cada escena escribe `statsEl.textContent` con líneas fijas (para poder verificar en el navegador):
```
Pico dominante: 60.03 Hz
Pico en banda cardiaca (0.7–3 Hz): 1.23 Hz
Amplitud en 59–61 Hz: 0.297 mV
Resolución: 0.088 Hz
```
La escena 4 añade además: `SNR: antes 4.7 dB · después 37.5 dB · mejora 32.8 dB`. Si el valor es `Infinity`, muestra `∞`.

### 2.6 `web/src/scenes/signalSpectrumScene.js` (builder_2, refactor de la escena base)

Se convierte en una **vista** sin renderer, cámara ni bucle propios:

```js
export const BANDS = [
  { id: "baseline",  label: "Línea base (< 0.5 Hz)",  from: 0,  to: 0.5, color: 0x7bd88f },
  { id: "muscle",    label: "Músculo (> 40 Hz)",      from: 40, to: 100, color: 0xc792ea },
  { id: "powerline", label: "Red eléctrica (60 Hz)",  from: 59, to: 61,  color: 0xffd166 },
];
export function createSignalSpectrumView({ showBands = false, showSecondary = false } = {})
  → { group: THREE.Group, setSignal(primary, fs, secondary = null), update(dt), onStats(fn), setBandsVisible(bool), dispose() }
```

Requisitos del maestro y de las notas:
- **Renombrar** los parámetros `window` a `segment` y **quitar** `setPowerline` y la suma interna de 60 Hz.
- **Buffers preasignados:** `segment` y `secondarySegment` (`Float64Array(8·fs)`) se crean en `setSignal` solo si cambia `fs`, y se reutilizan en cada frame. **No** se crean arreglos por frame en `update`.
- `setSignal`:
  - Guarda las referencias (no copia).
  - Si cambia la longitud de la ventana, recrea la línea y el `InstancedMesh`.
  - **No** reinicia el tiempo si solo cambian las muestras. Así, mover un deslizador no hace saltar la ventana.
- **Ventana visible sin bordes:** `start = fs + (floor(elapsed·fs) % (len − 2·fs − windowSamples))`.
- **Espectro con Hann:** `amplitudeSpectrum(segment, fs, { window: "hann" })`, sobre `segment` con la media restada. La normalización de la altura de las barras se mantiene.
  - `amplitudeSpectrum` asigna internamente sus arreglos cada 0.1 s. Se acepta: no es por frame y `fft.js` no se toca.
- **Señal secundaria** (`showSecondary`): segunda línea gris `0x5a6275` con opacidad 0.6 detrás de la principal, con la misma ventana. En la escena 4 es la señal con ruido; la principal (roja) es la filtrada.
- **Bandas** (`showBands`):
  - Un plano translúcido (`MeshBasicMaterial`, `transparent`, opacidad 0.18, `depthWrite: false`) por banda, detrás de las barras, que cubra de `freqToX(from)` a `freqToX(to)`.
  - **Ancho visual mínimo de 0.15** unidades: la banda de 0–0.5 Hz mide 0.06 en el eje lineal de 0–100 Hz y no se vería.
  - Etiqueta con `Sprite` y `CanvasTexture` sobre cada banda, con el color de la banda.
  - Se mantiene el marcador punteado de 60 Hz.
- **`dispose()`:** libera geometrías, materiales y texturas.

### 2.7 Escenas (builder_2)

| Archivo | Escena | Vista | Controles DOM (en `ctx.controlsEl`) | Estadísticas |
|---|---|---|---|---|
| `scenes/noiseScene.js` | **Escena 2 · La señal con ruido** (F3-3) | `showBands: false`; principal = `params.noisy` | 4 deslizadores `<input type="range">` con etiqueta y valor: `bw` "Deriva de línea base", `ma` "Ruido muscular" y `em` "Movimiento de electrodos" (0–1, paso 0.05, ganancia); `powerline` "Red eléctrica 60 Hz" (0–0.5 mV, paso 0.01). Valor inicial = `params.controls`. Evento `input` → `actions.setGain(name, value)` | Líneas de 2.5 |
| `scenes/spectrumScene.js` | **Escena 3 · El espectro** (F3-4) | `showBands: true`; principal = `params.noisy`; cámara más cerca del espectro | Una leyenda con las 3 bandas y su color (sin deslizadores) | Líneas de 2.5 |
| `scenes/filtersScene.js` | **Escena 4 · Los filtros** (F3-5) | `showBands: true`, `showSecondary: true`; principal = `params.filtered`, secundaria = `params.noisy` | 3 casillas: `notch` "Quitar 60 Hz", `highpass` "Quitar línea base (< 0.5 Hz)" y `lowpass` "Quitar > 40 Hz". Evento `change` → `actions.setFilter(name, checked)` | Líneas de 2.5 más la línea de SNR |

- Textos (`text`): español, 2–4 frases, sin fórmulas largas.
  - **Escena 2:** qué es cada ruido y que el ruido `bw`/`ma`/`em` es **real** (NSTDB) mientras que el de 60 Hz es **sintético**, dicho con honestidad según el handoff.
  - **Escena 3:** cada ruido vive en una zona de frecuencias; la fundamental no siempre es la barra más alta porque el QRS tiene armónicas.
  - **Escena 4:** se filtra modificando el espectro con transiciones suaves; la SNR mide la mejora; el ruido muscular real se solapa con el ECG, por eso el pasa bajas mejora poco la SNR.
- Si `enter` ocurre antes del primer `setParams`, la escena no falla y muestra "Cargando datos…".
- Si los controles cambian desde otra escena, `setParams` sincroniza los valores de los deslizadores y casillas **solo si la escena está activa**.

### 2.8 `web/src/main.js`, `web/index.html` y `web/src/style.css` (builder_1)

**`main.js`:**
- `store = createDataStore(import.meta.env.BASE_URL)`.
- `state = { recordName: "100", controls: defaultControls() }` y `cache = new Map()`.
- Al arrancar: `Promise.all([store.loadRecord(state.recordName), store.loadNoises()])`, luego `rebuild()` y `manager.start(0)`.
- `actions`:
  - `setGain(name, value)`: recorta con `GAIN_LIMITS`.
  - `setFilter(name, bool)`.
  - `setRecord(name)`.
  - `getState()`: devuelve una copia.
  - Cada acción modifica el estado y llama a `scheduleRebuild()`.
- `scheduleRebuild()` agrupa los cambios con `requestAnimationFrame`: **como máximo una** llamada a `buildSignal` por frame.
- El selector de registro es global en el panel.
- En **`import.meta.env.DEV`** expone `window.__ecg = { actions, manager, stats: () => manager.current().getStats(), lastBuildMs: () => number }`, solo para verificar en el navegador.
- Errores de carga: se muestran en `statsEl`.

**`index.html`:** se quita la casilla `#powerline`. Panel con:
- `h1` y subtítulo.
- Selector `#record` (se conserva).
- `#scene-counter`, `h2#scene-title`, `p#scene-text`, `div#scene-controls` y `p#info` (estadísticas).
- Navegación `button#prev` "← Anterior" y `button#next` "Siguiente →".

**`style.css`:**
- Estilos para `#scene-title`, `#scene-text`, `#scene-controls`, deslizador (`accent-color: var(--accent)`), leyenda y botones de navegación (deshabilitados con opacidad 0.4).
- `#scene { transition: opacity 250ms } #scene.fading { opacity: 0 }`.
- Panel con `max-height: calc(100vh − 32px); overflow-y: auto`.
- Se conserva la paleta y el ancho responsive existentes.

---

## 3. Pruebas

### 3.1 `web/src/pipeline.test.js` (builder_1, `node:test`, 6 pruebas)

Datos con `readFileSync(new URL("../public/data/<n>.json", import.meta.url))`.

| # | Prueba | Criterio | Prototipo |
|---|---|---|---|
| P1 | Sin ruido ni filtros | `noisy` es igual al ECG 100 en todas las muestras; `filtered === noisy`; `snr.before === Infinity`; `filtersActive === false` | — |
| P2 | 60 Hz + notch (F3-5 usa F2-3) | `gains.powerline = 0.3` y `filters.notch = true` → `snr.after − snr.before ≥ 10` dB | 4.67 → 37.52 |
| P3 | `bw` + pasa altas (F2-4) | `gains.bw = 1` y `filters.highpass = true` → mejora `≥ 10` dB | −11.01 → 12.15 |
| P4 | Caché de referencia | Dos llamadas con los mismos filtros y distintas ganancias → `cache.size === 1`; activar además `lowpass` → `cache.size === 2`. No modifica `controls` (comparación profunda antes y después) | — |
| P5 | `activeGain` | Sin filtros → `null`; los tres activos: `g(60) = 0`, `g(10) = 1`, `g(0.2) = 0`, `g(80) = 0` | — |
| P6 | `createDataStore` con `fetch` falso | Dos `loadRecord("100")` → `fetchFn` llamado 1 vez; `loadNoises()` pide las 3 URLs `…data/noise_bw.json` etc.; respuesta `ok: false` → error con el mensaje indicado | — |

Nota: `node --test` sin argumentos ya descubre `web/src/pipeline.test.js`.

### 3.2 Verificación en el navegador (la hace el planner con Playwright; los builders pueden hacer una prueba rápida con `npm run dev`)

Servidor: `npm run dev -- --port 5173 --strictPort` (config `fourier-ecg-web`). Registro 100.

| # | Acción | Criterio |
|---|---|---|
| B1 | Cargar la página | Sin errores de consola; se ve la escena 2 y el contador dice "1 / 3" |
| B2 | Navegación (F3-1) | "Siguiente", "→", "Anterior" y "←" recorren las 3 escenas; "Anterior" está deshabilitado en la primera y "Siguiente" en la última; título y texto cambian; hay transición de opacidad |
| B3 | Escena 2, 60 Hz = 0.3 (F3-3) | Tras unos 0.5 s, `Pico dominante` = **60.03 ± 0.1 Hz** y `Amplitud en 59–61 Hz` = **0.3 ± 0.03** |
| B4 | Escena 4, activar "Quitar 60 Hz" (F3-5) | `Amplitud en 59–61 Hz` cae **> 95 %** respecto a B3 (prototipo: al menos 99.2 % en todas las ventanas); `Pico dominante` < 45 Hz; la línea SNR muestra una mejora ≥ 10 dB. `Pico en banda cardiaca`: 3 lecturas separadas 1 s; **al menos 2** en **1.23 ± 0.15 Hz**. En 580 ventanas del registro 100, el 99 % da 1.23–1.32 y el 1 % cae en la 2.ª armónica, 2.46–2.55 |
| B5 | `bw` = 1, luego activar pasa altas | Línea SNR con mejora ≥ 10 dB; captura de pantalla antes y después (la línea base ondula y luego queda plana) |
| B6 | Escena 3 (F3-4) | Tres bandas translúcidas etiquetadas; el pico de 60 Hz cae dentro de la banda amarilla |
| B7 | Estado persistente | Los valores ajustados en la escena 2 siguen reflejados en los deslizadores al volver a ella; cambiar a 208 reconstruye sin errores |
| B8 | Rendimiento (F3-8 es aparte, aquí solo sin regresión) | Con los 3 filtros y los 4 ruidos activos, sin tocar controles: ≥ 55 fps de media en 3 s (se mide con `requestAnimationFrame` en `evaluate`); `__ecg.lastBuildMs()` < 100 |

---

## 4. Criterios de aceptación de la fase

1. `cd web && npm test` → **48 pruebas, 0 fallos** (42 + 6 P). Ningún archivo de `web/src/dsp/` modificado.
2. `npm run build` sin errores (el aviso de chunk > 500 kB de Three.js es conocido).
3. B1–B8 cumplidos en el navegador, con capturas de B3, B4 y B5 (antes y después).
4. `signalSpectrumScene.js` ya no contiene `setPowerline` ni el identificador `window` como parámetro, y no asigna arreglos por frame en `update` (salvo `amplitudeSpectrum` cada 0.1 s).
5. Se muestra solo el interior del registro: la ventana nunca incluye el primer ni el último segundo.
6. `git status`:
   - Nuevos: `pipeline.js`, `pipeline.test.js`, `scenes/sceneManager.js`, `scenes/noiseScene.js`, `scenes/spectrumScene.js` y `scenes/filtersScene.js`.
   - Modificados: `scenes/signalSpectrumScene.js`, `main.js`, `index.html` y `style.css`.
   - Además, el plan y `ROADMAP.md`.
7. `ROADMAP.md`: F3-1, F3-3, F3-4 y F3-5 marcadas como `[x]` por el planner tras verificar.

## 5. Reparto (sin archivos compartidos)

- **builder_1 (infraestructura):** `pipeline.js`, `pipeline.test.js`, `scenes/sceneManager.js`, `main.js`, `index.html` y `style.css`.
- **builder_2 (visual):** `scenes/signalSpectrumScene.js` (refactor), `scenes/noiseScene.js`, `scenes/spectrumScene.js` y `scenes/filtersScene.js`.
- **Integración:** `main.js` importa `createNoiseScene`, `createSpectrumScene` y `createFiltersScene` de esos archivos. Hasta que existan, la app no arranca; la prueba de humo en el navegador se hace cuando ambos terminan.
  - Si uno encuentra una incompatibilidad con el contrato del otro, **no** edita el archivo ajeno: se la reporta al planner.
- **planner:** verificación B1–B8 con Playwright, `ROADMAP.md` y commit tras la aceptación.

## Rollback

`git restore web/src/scenes/signalSpectrumScene.js web/src/main.js web/index.html web/src/style.css` y borrar los archivos nuevos. La escena base de `5547dc5` vuelve a funcionar.
