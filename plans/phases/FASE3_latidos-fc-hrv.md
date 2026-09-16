# Fase 3 · Detección de latidos, frecuencia cardiaca y HRV (F2-7 a F2-9)

**Plan maestro:** `plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md`, sección "Phase 3".
**Estado inicial:** commit `05a097c` (Fases 1 y 2 aceptadas). `cd web && npm test` → 30/30.
**Alcance:** solo archivos nuevos en `web/src/dsp/`. No se modifica ningún archivo existente.

Todos los números de "prototipo" salen de un script en Node con los datos reales y el algoritmo exacto descrito aquí.

**Precisión sobre el plan maestro:** el maestro pone todo en `heart.js`. Aquí se separa en `heart.js` (latidos y frecuencia cardiaca) y `hrv.js` (intervalos NN y HRV), para que los dos builders trabajen en paralelo sin compartir archivos. `hrv.js` no importa `heart.js`; solo sus pruebas de integración lo usan.

Formato de los datos: `100.json` y `208.json` tienen `fs = 360`, `samples` (108000) y `beats: [{sample, symbol}]`.

---

## 1. `web/src/dsp/heart.js` (nuevo)

Imports: `amplitudeSpectrum` de `./fft.js`; `spectralFilter`, `highpass`, `lowpass` y `combine` de `./filters.js`.

### 1.1 `detectRPeaks(signal, fs)` → `number[]` (índices de muestra, ascendentes)

Pan-Tompkins simplificado, con estos parámetros exactos:

1. **Pasa banda 5–15 Hz:** `bp = spectralFilter(signal, fs, combine(highpass(3, 2), lowpass(17, 2)))`. Con la convención de la Fase 2, la ganancia es 0 en ≤3 Hz, 1 en 5–15 Hz y 0 en ≥17 Hz. El filtro no tiene desfase, así que los picos no se desplazan.
2. **Derivada de 5 puntos:** `d[i] = (−bp[i−2] − 2·bp[i−1] + 2·bp[i+1] + bp[i+2])·fs/8` para `2 ≤ i < L−2`; en los extremos `d = 0`.
3. **Cuadrado:** `d[i]²`.
4. **Integración con ventana móvil centrada** (para no introducir retardo):
   - `W = round(0.15·fs) = 54` y `half = W >> 1 = 27`.
   - `integ[i]` = suma de los cuadrados en `[max(0, i−half), min(L, i−half+W))`, dividida entre `W`. Se calcula con sumas acumuladas, en O(L).
5. **Umbral adaptativo:**
   - Arranque según el maestro: `m0 = max(integ[0 .. min(L, 2·fs)))`, `SPKI = m0`, `NPKI = 0` y `THR = 0.5·m0`.
   - Candidatos: máximos locales, es decir `integ[i] > integ[i−1]` e `integ[i] ≥ integ[i+1]`, para `1 ≤ i < L−1`.
   - Si `v = integ[i] > THR` y `i − lastAccepted > refr`, con `refr = round(0.2·fs) = 72`:
     - Refinar: `best = argmax |bp[j]|` para `j` en `[i−srch, i+srch]` recortado al rango válido, con `srch = round(0.075·fs) = 27`.
     - Si ya hay picos y `best − últimoPico ≤ refr`, se descarta el candidato sin actualizar nada (`continue`).
     - Si no, se añade `best`, `lastAccepted = i` y `SPKI = 0.125·v + 0.875·SPKI`.
   - Si no pasa el umbral: `NPKI = 0.125·v + 0.875·NPKI`.
   - Tras cada candidato aceptado o de ruido: `THR = NPKI + 0.25·(SPKI − NPKI)`.

Validación: `fs` finito > 0 (si no, `RangeError`).

Prototipo:
- Registro 100: 371 detectados, 371 anotados, **TP 371, FP 0, FN 0**, unos 100 ms.
- Registro 208: TP 498, FP 0, FN 20, es decir sensibilidad 96.1 % y PPV 100 %.

### 1.2 `matchBeats(detected, annotated, toleranceSamples = 54)` → `{ tp, fp, fn, sensitivity, ppv }`

- Emparejamiento de dos punteros sobre arreglos ascendentes. Si `|d − a| ≤ tol`, cuenta como TP y avanzan los dos punteros; si no, avanza el menor.
- `fp = detected.length − tp` y `fn = annotated.length − tp`.
- `sensitivity = tp/(tp+fn)` y `ppv = tp/(tp+fp)`. Si un denominador es 0, el valor es **0**.

### 1.3 `heartRate(peaks, fs)` → lpm

- `60 / mediana(RR en s)`.
- Lanza `Error` si hay menos de 2 picos.

### 1.4 `heartRateFromSpectrum(signal, fs)` → lpm

- `amplitudeSpectrum(signal, fs, { window: "hann" })` sobre **la señal completa que se recibe** (en las pruebas, las 108000 muestras).
- Busca el bin con amplitud máxima con `0.7 ≤ freqs ≤ 3` y devuelve `freqs[k]·60`.

Prototipo:
- Registro 100: `heartRate` = **74.23** y `heartRateFromSpectrum` = **74.16** (anotaciones: 74.2).
- Registro 208: 105.9 y **132.8**. Con bigeminismo ventricular, el pico espectral se va a otro armónico; es un hallazgo para la exposición, no un fallo.

## 2. `web/src/dsp/hrv.js` (nuevo)

Imports: `fft` y `nextPowerOfTwo` de `./fft.js`; `hann` de `./windows.js`.

Unidades: tiempos e intervalos de entrada en **segundos**; `sdnn` y `rmssd` en **ms**; `lf` y `hf` en **ms²**.

### 2.1 `nnFromAnnotations(beats, fs)` → `{ times, intervals, beatsUsed }`

- Para `i ≥ 1`, si `beats[i].symbol === "N"` y `beats[i−1].symbol === "N"`:
  - `intervals.push((beats[i].sample − beats[i−1].sample)/fs)`.
  - `times.push(beats[i].sample/fs)`.
- `beatsUsed` = número de latidos **distintos** que participan en algún par N→N.

Prototipo:
- Registro 100: 362 intervalos, 367 latidos.
- Registro 208: **129 intervalos, 209 latidos usados (≤ 278)**.

### 2.2 `nnFromPeaks(peaks, fs)` → `{ times, intervals }`

- Los RR se calculan desde los picos detectados: `rr[i] = (peaks[i+1] − peaks[i])/fs` y `t[i] = peaks[i+1]/fs`.
- Mediana local de `rr[max(0, i−5) .. min(n−1, i+5)]` (11 valores, recortada en los extremos).
- Se conserva el intervalo si `|rr[i] − med| ≤ 0.2·med`.

Prototipo: registro 100 conserva 364 de 370; registro 208, 363 de 499.

### 2.3 `hrv(times, intervals)` → `{ count, sdnn, rmssd, lf, hf, lfHf }`

- Lanza `Error` si hay menos de 3 intervalos o si las longitudes no coinciden.
- `count = intervals.length`.
- `sdnn` = desviación estándar muestral (N−1) de `intervals` × 1000.
- `rmssd = sqrt(Σ(diff²)/(count−1))` × 1000.
- Espectro:
  1. Interpolación lineal de `intervals` en función de `times`, a 4 Hz, desde `times[0]` hasta `times[último]`, con `N = floor((tEnd − t0)·4) + 1` muestras. Si un punto cae entre dos tiempos se interpola; fuera del rango se usa el extremo.
  2. Restar la media, multiplicar por `hann(N)`, rellenar con ceros hasta `nextPowerOfTwo(N)` y aplicar la FFT.
  3. PSD de un lado: `P[k] = 2·(re²+im²)/(4·U)` con `U = Σw²`, para `1 ≤ k < n/2`, en s²/Hz. Con `df = 4/n`:
     - `lf = Σ P[k]·df` para `0.04 ≤ f < 0.15`.
     - `hf = Σ P[k]·df` para `0.15 ≤ f < 0.4`.
     - Ambas en s² y convertidas a ms² (×1e6).
  4. `lfHf = lf / hf`.
- **Incertidumbre (según el maestro):** no hay verdad de referencia de LF/HF real en JS; la validación contra `scipy` es la Fase 5.

Prototipo:
- Registro 100 (anotaciones): SDNN 25.4 ms, RMSSD 26.0 ms, LF 16.2, HF 444.9, **LF/HF 0.036**.
- Registro 208 (anotaciones): SDNN 30.5, RMSSD 33.2, LF 227.1, HF 63.6, **LF/HF 3.57**.
- Con detector: 100 → 0.079; 208 → 0.82. En el 208 la diferencia es grande porque el filtro de ±20 % deja pasar los latidos `F`.

## 3. Pruebas

`fs = 360`. Datos con `readFileSync(new URL("../../public/data/<n>.json", import.meta.url))`.

### 3.1 `web/src/dsp/heart.test.js` (6 pruebas)

| # | Prueba | Criterio | Prototipo |
|---|---|---|---|
| H1 | **Detector en el registro 100 (F2-7)** | `matchBeats(detectRPeaks(ecg), beats.map(b => b.sample))` → sensibilidad **> 0.95** y PPV **> 0.95**. Imprimir TP/FP/FN, sensibilidad, PPV y ms | 371/0/0, 100 %/100 % |
| H2 | **FC por dos métodos en el registro 100 (F2-8)** | `heartRate` y `heartRateFromSpectrum` (señal completa) dentro de **74.2 ± 3** lpm y con `|diferencia| ≤ 3`. Imprimir ambos | 74.23 y 74.16 |
| H3 | Registro 208 (solo informativo) | Imprimir sensibilidad, PPV y las dos FC. Solo se exige `tp > 0` y valores finitos | 96.1 %/100 %; 105.9 y 132.8 |
| H4 | `matchBeats` unitario | det `[100, 300, 520, 900]` y ann `[110, 300, 700]` con tol 54 → `tp 2, fp 2, fn 1`, sensibilidad 2/3 y PPV 0.5. Con det `[]` y ann `[5]` → sensibilidad 0 y PPV 0 | igual |
| H5 | Detector sintético | 20 s a 360 Hz: gaussianas de amplitud 1 y σ = 10 ms cada 288 muestras, empezando en la muestra 144 y terminando antes de `L − 72`, más ruido uniforme ±0.01 con semilla fija (LCG `seed = seed·16807 % 2147483647`). Se detectan **exactamente 25** picos y cada uno queda a ≤ 2 muestras de su centro | 25; error 0 |
| H6 | `heartRate` unitario | Picos cada 288 muestras → **75** lpm (±1e-9). Con 1 pico lanza error | — |

### 3.2 `web/src/dsp/hrv.test.js` (6 pruebas)

| # | Prueba | Criterio | Prototipo |
|---|---|---|---|
| V1 | `nnFromAnnotations` unitario | Símbolos `N N V N N N` en las muestras `0, 300, 500, 800, 1100, 1400` con `fs = 100` → `intervals = [3, 3, 3]`, `times = [3, 11, 14]` y `beatsUsed = 5` | — |
| V2 | `nnFromPeaks` unitario | Picos `0, 288, 576, 864, 1000, 1152, 1440, 1728, 2016` con `fs = 360` → se descartan los RR de 136 y 152 muestras y quedan 6 intervalos de 0.8 s | — |
| V3 | **HRV sintética, escala correcta** | Serie de RR con `rr(t) = 0.8 + 0.05·sin(2π·0.1t) + 0.03·sin(2π·0.25t)` durante 300 s, generada latido a latido: `t += rr(t)`, luego `times.push(t)` e `intervals.push(rr(t))`. Criterios: **LF = 1250 ± 10 %** ms²; HF entre 315 y 495 ms²; LF/HF entre 2.5 y 4; SDNN = 41.2 ± 10 % ms | LF 1198, HF 344, cociente 3.48, SDNN 41.3 |
| V4 | Registro 100 con anotaciones (F2-9) | `lfHf` finito y > 0; `sdnn` y `rmssd` en (0, 200) ms. Imprimir todo | 0.036; 25.4; 26.0 |
| V5 | **Registro 208 con anotaciones (F2-9)** | `beatsUsed ≤ 278`; `lfHf` finito y > 0. Imprimir todo | 209 latidos, 129 intervalos; 3.57 |
| V6 | Integración con el detector (100 y 208) | `nnFromPeaks(detectRPeaks(...))` y luego `hrv`: `lfHf` finito y > 0 en ambos. Imprimir los dos. Importa `./heart.js` | 0.079 y 0.82 |

**Nota sobre V3:** HF sale por debajo del valor teórico (344 frente a 450) porque la interpolación lineal entre latidos atenúa las frecuencias altas: a 0.25 Hz con RR de 0.8 s, la potencia se multiplica por `sinc²(0.2)² ≈ 0.77`, y 450 × 0.77 = 345. Coincide con lo medido, lo que confirma que la escala es correcta. Los límites de V3 contemplan este efecto, y también es material para la teoría.

## 4. Criterios de aceptación de la fase

1. `cd web && npm test` → **42 pruebas, 0 fallos** (30 anteriores + 6 H + 6 V).
2. **F2-7:** sensibilidad y PPV del registro 100 > 95 % (H1).
3. **F2-8:** FC por picos y por espectro dentro de 74.2 ± 3 lpm y coinciden con ±3 lpm (H2).
4. **F2-9:** HRV (SDNN, RMSSD, LF, HF, LF/HF) impresa para 100 y 208; el 208 usa ≤ 278 latidos (V4, V5).
5. La escala de HRV queda validada con la señal sintética (V3).
6. `npm run build` sin errores.
7. `git status` solo muestra `heart.js`, `heart.test.js`, `hrv.js` y `hrv.test.js` nuevos, además del plan y `ROADMAP.md`.
8. Rollback del maestro: si H1 no llegara a 95 %, la prueba se marca `todo` con el valor medido y se anota en `ROADMAP.md`. El prototipo da 100 %, así que no se espera.

## 5. Reparto (sin archivos compartidos)

- **builder_1:** `heart.js` y `heart.test.js` (H1–H6).
- **builder_2:** `hrv.js` y `hrv.test.js` (V1–V6). V1–V5 no dependen de builder_1. V6 importa `./heart.js`; si falla solo porque `heart.js` aún no existe, se espera. Si falla por un defecto de `heart.js`, se reporta al planner sin editarlo.
- **planner:** verificación, marcar F2-7 a F2-9 en `ROADMAP.md` y commit tras la aceptación.

## Notas que siguen vigentes para la Fase 4 (de la Fase 2)

- Filtrar **el registro completo**, no la ventana de 8 s.
- **No mostrar el primer ni el último segundo** del resultado filtrado (artefacto de borde del relleno por reflejo, hasta 0.43).
- Filtrar tarda 24–40 ms: no hace falta Web Worker.

## Rollback

Borrar los 4 archivos nuevos; no afectan código existente.
