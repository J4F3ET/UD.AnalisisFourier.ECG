# Procesamiento de la señal ECG (ruido, filtros, latidos, HRV) y conexión a la escena 3D

**Date:** 2026-09-16
**Status:** PLANNED
**Bead(s):** none (`bd` no instalado)
**Epic:** Proyecto universitario de Análisis de Fourier · "Del latido al espectro"
**Chain:** `standalone-040a42b2` seq `1` (copiado del handoff)
**Context:** Ver `HANDOFF_ecg-fourier-bootstrap_2026-09-16.md` para datos de la sesión, pruebas y decisiones.

---

## Problem Statement

El proyecto tiene la base lista (Fase 0 de `ROADMAP.md`): datos reales de PhysioNet en JSON, FFT propia que coincide con NumPy (7/7 pruebas) y una escena que muestra señal y espectro, con un pico de 1.23 Hz en el registro 100 y de 60.03 Hz al añadir interferencia. Pero **todavía no hace nada con Fourier más allá de mostrar el espectro**: no mezcla el ruido real, no filtra, no detecta latidos ni calcula HRV. Eso es el núcleo que el equipo debe demostrar en la exposición (escenas 2 a 5). Este plan implementa la Fase 2 del ROADMAP (procesamiento, con pruebas numéricas) y conecta el ruido y los filtros a la visualización (F3-1, F3-3 a F3-5). Ver "Evidence & Data" en el handoff para los números de referencia.

## Key Findings

- La FFT propia usa la misma convención que NumPy y `amplitudeSpectrum` escala con la longitud original → se puede reutilizar tal cual para filtros y HRV. → Fases 1, 2 y 3
- El registro 100 tiene 371 latidos anotados en 300 s (74.2 lpm) y el pico FFT observado fue 1.23 Hz (73.8 lpm): **las anotaciones son una verdad de referencia fiable** para validar el detector. → Fase 3
- El registro 208 tiene 518 latidos, de los cuales 168 son `V` y 72 son `F`: la HRV debe usar solo intervalos NN. → Fase 3
- MIT-BIH casi no tiene ruido de 60 Hz; el ruido `bw`, `ma` y `em` sí es real (NSTDB), pero el de 60 Hz es sintético (amplitud actual 0.3 mV en la escena). → Fase 1
- La resolución espectral con la ventana de 8 s es 0.088 Hz; el registro completo (108000 → 131072 muestras) da 0.0027 Hz, suficiente para separar la deriva de línea base (<0.5 Hz) de la frecuencia cardiaca (1–2 Hz). → Fase 2: filtrar el registro completo
- La escena crea un `Float64Array(2880)` por frame y usa un parámetro `window` que oculta el global. → Fase 4
- `amplitudeSpectrum` no aplica ventana: la fuga espectral es visible (senoide 720→1024 dio amplitud >0.6, no ~1). → Fase 1

## Anti-Goals (What NOT To Do)

- **No volver a la idea de radio/antenas ni hacer de las balanzas el tema principal.** El área asignada es medicina y el ECG fue elegido por tener datos; las balanzas son solo el extra X-3.
- **No reemplazar la FFT propia** por `AnalyserNode` de Web Audio ni por una librería. Demostrar la implementación es parte del objetivo.
- **No usar filtros "ladrillo"** (poner bins a cero de golpe): producen oscilaciones de Gibbs alrededor de los QRS. Usar transiciones con coseno.
- **No añadir Vitest/Jest**: las pruebas usan `node:test`.
- **No subir a GitHub (F0-6) ni asignar personas/fechas** sin respuesta del usuario sobre nombre, visibilidad, fecha de entrega y tamaño del equipo.
- **Sin diagnóstico automático ni IA.**

## Plan

### Phase 1: Mezcla de ruido y ventanas (F2-1, F2-2)

**Goal:** Construir la señal con ruido que verá el público (ECG real + ruido real + 60 Hz) y reducir la fuga espectral con la ventana de Hann.

**Why this approach:** El ruido NSTDB ya está exportado a la misma frecuencia (360 Hz) y longitud (108000) que los ECG, así que la mezcla es una suma muestra a muestra; la ventana de Hann es la estándar y corrige la fuga medida en la prueba de 60 Hz.

- Crear `web/src/dsp/noise.js` con `mixSignal(ecg, noises, gains, fs)`:
  - `noises = { bw, ma, em }` (arreglos de muestras), `gains = { bw, ma, em, powerline }` con valores por defecto 0.
  - Suma `gains.bw * bw[i] + gains.ma * ma[i] + gains.em * em[i]` y `gains.powerline * sin(2π·60·i/fs)` usando el índice absoluto (igual que la escena actual) para que la fase sea continua.
  - Longitud de salida: el mínimo de las longitudes (protege si algún archivo es más corto). Devuelve `Float64Array`.
  - Constante exportada `POWERLINE_HZ = 60`.
- Crear `web/src/dsp/windows.js` con `hann(n)` (`0.5 − 0.5·cos(2πi/(n−1))`) y `applyWindow(signal, w)`.
- Extender `amplitudeSpectrum(signal, fs, { window: "hann" })` en `fft.js`: si se pide ventana, multiplicar antes de la FFT y escalar por `2 / Σw` (en vez de `2 / len`) para que una senoide de amplitud A siga dando ~A. Sin opción, el comportamiento actual no cambia (las 7 pruebas siguen valiendo).
- Pruebas en `noise.test.js`: con todas las ganancias en 0 la salida es igual al ECG; con solo `powerline = 0.3` el pico con Hann está en 60 ± 0.1 Hz con amplitud 0.3 ± 0.03.
- Pruebas en `windows.test.js`: `hann(5)` = `[0, 0.5, 1, 0.5, 0]`; senoide de 60.5 Hz (fuera de bin) con 1024 muestras: la suma de amplitudes a más de 5 Hz del pico es al menos 10 veces menor con Hann que sin ventana.

**Files:** crear `web/src/dsp/noise.js`, `noise.test.js`, `windows.js`, `windows.test.js`; modificar `web/src/dsp/fft.js` (opción de ventana).
**Validates with:** `cd web && npm test` → las 7 pruebas originales y las nuevas pasan.
**Rollback:** borrar los archivos nuevos y revertir `fft.js` con `git checkout web/src/dsp/fft.js`.

### Phase 2: Filtros en el dominio de la frecuencia y SNR (F2-3 a F2-6)

**Goal:** Eliminar cada tipo de ruido modificando el espectro y medir la mejora con un número.

**Why this approach:** Filtrar en frecuencia (FFT → ganancia por bin → FFT inversa) es lo más demostrativo de Fourier para la exposición. Hacerlo sobre el registro completo da resolución de 0.0027 Hz, suficiente para cortar en 0.5 Hz sin tocar la FC.

- Crear `web/src/dsp/filters.js` con `spectralFilter(signal, fs, gainFn)`:
  - Restar la media, rellenar hasta potencia de 2 **con reflejo de la señal** (no con ceros, para evitar un salto brusco al final), FFT, multiplicar cada bin por `gainFn(|f|)`, FFT inversa, recortar a la longitud original y sumar la media.
  - Frecuencia de cada bin: `k·fs/N` si `k ≤ N/2`, si no `(k − N)·fs/N`; se usa `|f|` para tratar igual frecuencias positivas y negativas (la señal sigue siendo real).
- Funciones de ganancia con transición coseno (evitan Gibbs):
  - `notch(f0 = 60, halfWidth = 0.5, transition = 0.5)` → 0 en `|f − 60| ≤ 0.5`, sube a 1 en 0.5 Hz más.
  - `highpass(fc = 0.5, transition = 0.3)`.
  - `lowpass(fc = 40, transition = 5)`.
  - `combine(...gains)` multiplica ganancias.
- `snrDb(reference, test)` = `10·log10(Σref² / Σ(ref − test)²)`.
- Pruebas en `filters.test.js`:
  - Sintética: `sin(2π·1.2t) + 0.5·sin(2π·60t)`, 10 s. Tras `notch`, la amplitud en 60 Hz baja más de 95 % y la de 1.2 Hz cambia menos de 2 %.
  - Real: ECG 100 + 60 Hz (0.3 mV). La SNR contra el ECG original debe **mejorar al menos 10 dB** tras `notch`. Si no se cumple, registrar el valor real y revisar el ancho del notch antes de relajar el criterio.
  - Real: ECG 100 + `bw`. La SNR mejora tras `highpass`. Advertencia: el ECG 100 original también tiene algo de deriva, así que la referencia justa es el ECG 100 pasado por el mismo `highpass`.
  - Transición suave: en la señal sintética, el sobreimpulso máximo tras el filtro es menor a 5 % de la amplitud.
- Medir en consola cuánto tarda filtrar 131072 muestras (se espera menos de 100 ms; si tarda más, se necesita un Web Worker en la Fase 4).

**Files:** crear `web/src/dsp/filters.js` y `filters.test.js`.
**Validates with:** `npm test` con todas las pruebas en verde y valores de SNR impresos en la salida de la prueba para copiarlos al documento de teoría.
**Rollback:** borrar los dos archivos; no afectan código existente.

### Phase 3: Detección de latidos, frecuencia cardiaca y HRV (F2-7 a F2-9)

**Goal:** Obtener métricas clínicas (FC y LF/HF) validadas contra las anotaciones de los especialistas.

**Why this approach:** Las anotaciones de MIT-BIH dan verdad de referencia (371 latidos en el registro 100), así que el detector se puede medir con sensibilidad y valor predictivo, no "a ojo".

- Crear `web/src/dsp/heart.js` con `detectRPeaks(signal, fs)` (Pan-Tompkins simplificado):
  - Pasa banda 5–15 Hz con `spectralFilter` (Fase 2), derivada, cuadrado, integración con ventana móvil de 150 ms (54 muestras).
  - Umbral adaptativo: arranca en 0.5 × el máximo de los primeros 2 s y se actualiza con promedios de picos de señal y de ruido.
  - Periodo refractario de 200 ms (72 muestras).
  - Refinar la posición al máximo de `|señal filtrada|` en ±75 ms.
- `matchBeats(detected, annotated, toleranceSamples = 54)` → `{ tp, fp, fn, sensitivity, ppv }` (tolerancia de 150 ms, estándar de la literatura).
- `heartRate(peaks, fs)` = 60 / mediana de los intervalos RR; `heartRateFromSpectrum(signal, fs)` = pico de `amplitudeSpectrum` (con Hann) dentro de 0.7–3 Hz × 60.
- `hrv(rrTimes, rrIntervals)`:
  - Filtrar intervalos NN: con anotaciones, solo pares `N→N`; solo con detector, descartar RR fuera de ±20 % de la mediana local.
  - Interpolar lineal a 4 Hz (300 s → 1200 muestras), restar la media, ventana de Hann, FFT.
  - Potencia en LF (0.04–0.15 Hz) y HF (0.15–0.4 Hz) y cociente LF/HF. Añadir SDNN y RMSSD, que son baratos y sirven como comprobación.
- Pruebas en `heart.test.js` (leen `web/public/data/100.json` y `208.json` con `readFileSync`):
  - Registro 100: sensibilidad y PPV mayores a 95 %.
  - Registro 100: `heartRate` y `heartRateFromSpectrum` dentro de 74.2 ± 3 lpm.
  - Registro 208: solo imprimir sensibilidad y PPV (los latidos `V` tienen otra forma; documentar el valor, no bloquear).
  - HRV: LF/HF es finito y positivo en 100 y 208, y el 208 con filtrado NN usa 278 latidos o menos.
- **Incertidumbre:** no hay verdad de referencia para LF/HF en JS; se valida contra `scipy` en la Fase 5.

**Files:** crear `web/src/dsp/heart.js` y `heart.test.js`.
**Validates with:** `npm test`; sensibilidad y PPV del 100 mayores a 95 %; FC de ambos métodos en 71.2–77.2 lpm.
**Rollback:** borrar los dos archivos. Si el detector no llega a 95 %, dejar la prueba con el valor medido marcada `todo` y anotarlo en `ROADMAP.md`; no bloquea la Fase 4.

### Phase 4: Sistema de escenas y conexión de ruido y filtros (F3-1, F3-3, F3-4, F3-5)

**Goal:** Que el público vea en vivo cómo aparece cada ruido en el espectro y cómo cada filtro lo elimina.

**Why this approach:** Procesar el registro completo una vez por cada cambio de control (mezcla + filtros) y que la escena solo muestre ventanas evita repetir FFT grandes en cada frame, y corrige la asignación de memoria por frame detectada.

- Crear `web/src/scenes/sceneManager.js`:
  - Renderer, cámara y `OrbitControls` compartidos.
  - Interfaz de escena `{ enter(), exit(), update(dt), setParams(params) }`.
  - Botones anterior/siguiente y flechas del teclado.
  - Panel con título y texto explicativo por escena.
- Crear `web/src/pipeline.js`: `buildSignal(record, noises, controls)` = `mixSignal` → `spectralFilter` con las ganancias activas → devuelve `{ noisy, filtered, snr }`. Carga los 3 JSON de ruido una vez.
- Refactorizar `signalSpectrumScene.js`:
  - Renombrar el parámetro `window` a `segment`.
  - Buffer de ventana preasignado y reutilizado.
  - `setSignal(samples)` en lugar de leer `data.samples` y sumar 60 Hz internamente (quitar `setPowerline`).
  - Espectro con Hann.
  - Resaltar bandas con planos translúcidos: <0.5 Hz (línea base), >40 Hz (músculo), 60 Hz.
- Escenas nuevas a partir de la base:
  - **Escena 2:** controles deslizantes para `bw`, `ma`, `em` y 60 Hz.
  - **Escena 3:** espectro con las bandas etiquetadas.
  - **Escena 4:** interruptores de los tres filtros, señal con ruido y filtrada superpuestas, SNR en el panel.
- Actualizar `index.html` y `main.js` para usar el gestor y los controles por escena.
- Si filtrar 131072 muestras tardó más de 100 ms en la Fase 2, mover `buildSignal` a un Web Worker.

**Files:** crear `web/src/scenes/sceneManager.js`, `web/src/pipeline.js` y los archivos de escenas nuevas; modificar `signalSpectrumScene.js`, `main.js`, `index.html` y `style.css`.
**Validates with:**
- `npm test` y `npm run build` sin errores.
- En el navegador (`preview_start` con `fourier-ecg-web`, puerto 5173), registro 100:
  - Con 60 Hz activado, el pico está en ≈60.03 Hz.
  - Con el filtro de 60 Hz, el pico vuelve a ≈1.2 Hz y la SNR aparece en el panel.
  - Con `bw` al máximo, la línea base ondula y el filtro pasa altas la aplana.
- Sin errores de consola y a unos 60 fps estables.

**Rollback:** `git restore` de `signalSpectrumScene.js`, `main.js` e `index.html`, y borrar los archivos nuevos. La escena base del commit `64817cd` vuelve a funcionar.

### Phase 5: Validación cruzada con Python (F2-10)

**Goal:** Tener evidencia independiente de que los filtros y la HRV en JS son correctos, para citarla en la exposición.

**Why this approach:** `scipy` es la referencia aceptada; con las pruebas de la FFT contra NumPy ya funcionó este mismo patrón.

- Crear `web/scripts/export_results.mjs`: ejecuta `pipeline.js` y `heart.js` sobre 100 y 208 y escribe `data/results/js_results.json` con SNR, sensibilidad, PPV, FC, SDNN, RMSSD, LF, HF y LF/HF.
- Crear `data/validate_dsp.py`:
  - Mismas mezclas; filtros con `scipy.signal.iirnotch(60, Q=30)` + `butter` + `filtfilt`; comparar SNR con la versión JS (se esperan valores cercanos, no idénticos).
  - HRV con los latidos anotados `N→N`, interpolación a 4 Hz y `scipy.signal.welch`; comparar LF/HF con la versión JS con tolerancia de ±15 %.
  - Imprimir una tabla que se pueda pegar en `docs/teoria.md`.
- Documentar cualquier diferencia y su causa, por ejemplo filtro ideal en frecuencia frente a IIR, o periodograma frente a Welch.

**Files:** crear `web/scripts/export_results.mjs`, `data/validate_dsp.py` y `data/results/` (commitear el JSON y la tabla).
**Validates with:** `node web/scripts/export_results.mjs && .venv/Scripts/python data/validate_dsp.py` → tabla con diferencias dentro de tolerancia o explicadas.
**Rollback:** borrar los archivos; es solo verificación.

## Dependencies & Order

- Fase 1 → Fase 2 → Fase 3 (el detector usa `spectralFilter` para el pasa banda).
- La Fase 4 necesita las Fases 1 y 2; **no** necesita la 3 (la escena 5 de diagnóstico queda para después).
- La Fase 5 necesita las Fases 2 y 3, y **puede ir en paralelo con la Fase 4** (en un worktree aparte).
- Al terminar cada fase: marcar en `ROADMAP.md` los IDs correspondientes como `[x]` y hacer un commit por fase.

## Risks & Mitigations

- **El filtro de 60 Hz no mejora 10 dB** (probabilidad media: el ECG tiene energía propia cerca de 60 Hz). Mitigación: probar anchos 0.25–1 Hz, reportar el mejor y documentar el compromiso.
- **Oscilaciones de Gibbs visibles en los QRS** (probabilidad media con transiciones cortas). Mitigación: alargar la transición del coseno y medir el sobreimpulso con la prueba de la Fase 2.
- **El detector no llega a 95 % en el 208** (probabilidad alta por los latidos `V` y `F`). Mitigación: el criterio duro aplica solo al 100; el resultado del 208 se reporta como hallazgo para la exposición.
- **Rendimiento del filtrado en el hilo principal** (probabilidad baja: FFT de 131072 debería tardar decenas de ms). Mitigación: Web Worker.
- **Relleno por reflejo mal implementado** crea artefactos al final de la señal. Mitigación: prueba que compare la señal filtrada con ganancia 1 contra la original (error < 1e-9).

## Success Criteria

- **Mínimo viable:**
  - Las Fases 1 y 2 completas.
  - `npm test` en verde con al menos 15 pruebas.
  - El filtro de 60 Hz elimina más de 95 % del pico sintético.
  - La escena muestra el pico de 60 Hz aparecer y desaparecer al activar el filtro.
- **Éxito completo:**
  - Las 5 fases completas.
  - Detector con sensibilidad y PPV mayores a 95 % en el registro 100.
  - FC por dos métodos dentro de 74.2 ± 3 lpm.
  - LF/HF en JS dentro de ±15 % de `scipy`.
  - Escenas 2, 3 y 4 navegables sin errores de consola.
  - F2-1 a F2-10, F3-1 y F3-3 a F3-5 marcadas `[x]` en `ROADMAP.md`.

## Quick Start

```bash
# Restaurar contexto completo
cat plans/handoffs/HANDOFF_ecg-fourier-bootstrap_2026-09-16.md

# Archivos clave para la Fase 1
cat web/src/dsp/fft.js
cat web/src/dsp/fft.test.js
cat web/src/scenes/signalSpectrumScene.js   # currentWindow() tiene la suma de 60 Hz actual
cat ROADMAP.md

# Datos de referencia
ls -la web/public/data/   # 100, 208, noise_bw, noise_ma, noise_em (108000 muestras, 360 Hz)

# Verificar estado inicial (debe dar 7 pass)
cd web && npm test

# Primera acción concreta
# Crear web/src/dsp/windows.js (hann, applyWindow) + windows.test.js con hann(5) = [0, 0.5, 1, 0.5, 0]
```
