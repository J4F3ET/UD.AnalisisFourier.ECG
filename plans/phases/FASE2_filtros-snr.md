# Fase 2 · Filtros en el dominio de la frecuencia y SNR (F2-3 a F2-6)

**Plan maestro:** `plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md`, sección "Phase 2".
**Estado inicial:** commit `1ecc4d7` (Fase 1 aceptada). `cd web && npm test` → 19/19.
**Alcance:** solo `web/src/dsp/`. No se toca `fft.js`, `windows.js`, `noise.js` ni sus pruebas, ni la escena.

Todos los números de "prototipo" salen de un script en Node con los datos reales (registro 100, ruido NSTDB) y la implementación descrita aquí.

---

## 1. `web/src/dsp/filters.js` (nuevo)

Imports: `fft`, `ifft` y `nextPowerOfTwo` de `./fft.js`.

### 1.1 `spectralFilter(signal, fs, gainFn)` → `Float64Array`

Validación: `fs` finito > 0 (si no, `RangeError`); `gainFn` debe ser función (si no, `TypeError`); `signal.length ≥ 1`.

Pasos, con `L = signal.length`, `n = nextPowerOfTwo(L)` y `P = n − L`:
1. `mean` = media de `signal`. `re[i] = signal[i] − mean` para `i < L`.
2. **Relleno por reflejo repartido en los dos extremos**, para que la señal periódica que "ve" la FFT sea continua también en el punto de vuelta `n−1 → 0`:
   - `a = ceil(P/2)`, `b = P − a`.
   - `re[L + j] = re[L − 2 − j]` para `j < a` (refleja el final sin repetir la última muestra).
   - `re[n − 1 − j] = re[1 + j]` para `j < b` (refleja el inicio, de modo que `re[n−1] = re[1]` y la vuelta a `re[0]` es suave).
   - Si `L = 1` no hay relleno (`P = 0`). Para `L ≥ 2`, los índices siempre son válidos porque `P ≤ L − 1`.
3. `fft(re, im)`.
4. Para cada `k`: `f = |(k ≤ n/2 ? k : k − n)·fs/n|` y `g = gainFn(f)`; `re[k] *= g` e `im[k] *= g`.
5. `ifft(re, im)`.
6. `out[i] = re[i] + mean·gainFn(0)` para `i < L`.

   **Precisión sobre el plan maestro** ("sumar la media"): la media es la componente de 0 Hz, así que se suma multiplicada por la ganancia en 0 Hz. Con ganancia 1 el resultado es idéntico al del plan maestro; con el pasa altas la DC se elimina, que es lo correcto.
7. No modifica `signal`.

Prototipo con el ECG 100 completo (108000 → 131072 muestras) y ganancia 1: error máximo **4.7e-12**. Filtrar tarda **22–41 ms**, por debajo del límite de 100 ms, así que **no hace falta un Web Worker** en la Fase 4.

### 1.2 Funciones de ganancia (todas devuelven `f => número en [0, 1]`)

Transición coseno común: `cosStep(x) = x ≤ 0 ? 0 : x ≥ 1 ? 1 : 0.5 − 0.5·cos(πx)`.

Convención: `fc` es el **borde de la banda eliminada**, y la transición ocurre del lado de la banda que se conserva. Así "quitar < 0.5 Hz" y "quitar > 40 Hz" (ROADMAP F2-4 y F2-5) significan literalmente ganancia 0 en esas bandas.

| Función | Por defecto | Definición |
|---|---|---|
| `notch(f0, halfWidth, transition)` | `60, 0.5, 0.5` | `cosStep((|f − f0| − halfWidth) / transition)` → 0 en 59.5–60.5 Hz, 1 fuera de 59–61 Hz |
| `highpass(fc, transition)` | `0.5, 0.3` | `cosStep((f − fc) / transition)` → 0 en ≤ 0.5 Hz, 1 en ≥ 0.8 Hz |
| `lowpass(fc, transition)` | `40, 5` | `cosStep((fc − f) / transition)` → 1 en ≤ 35 Hz, 0 en ≥ 40 Hz |
| `combine(...gains)` | — | `f => producto de g(f)`; `combine()` devuelve `f => 1` |

Validación al crear la ganancia: `transition > 0`, `halfWidth ≥ 0` y `fc`/`f0` finitos ≥ 0. Si no se cumple, lanza `RangeError`.

### 1.3 `snrDb(reference, test)` → número

- `10·log10(Σref² / Σ(ref − test)²)`.
- Lanza `Error` si las longitudes son distintas.
- Si el error es 0, devuelve `Infinity`.

## 2. Pruebas

Se reparten en **dos archivos** para que los builders trabajen en paralelo sin compartir archivos. Esto también es una precisión sobre el plan maestro, que solo menciona `filters.test.js`.

`fs = 360`. Helper local `bandMax(x, lo, hi)`: máximo de `amplitudeSpectrum(x, 360, { window: "hann" }).amps` con `lo ≤ freqs ≤ hi`.

### 2.1 `web/src/dsp/filters.test.js`: unitarias y sintéticas (6 pruebas)

| # | Prueba | Criterio | Prototipo |
|---|---|---|---|
| U1 | Identidad con relleno por reflejo (riesgo del plan maestro) | `gainFn = () => 1` devuelve la entrada con error máximo `< 1e-9` en: ECG 100 completo (108000), ruido aleatorio de 1024 (sin relleno), longitudes 3, 5 y 1. La entrada no cambia | 4.7e-12 |
| U2 | Valores de las ganancias | `notch()`: 60→0, 60.5→0, 60.75→0.5, 59.25→0.5, 61→1, 1.2→1. `highpass()`: 0→0, 0.5→0, 0.65→0.5, 0.8→1. `lowpass()`: 35→1, 37.5→0.5, 40→0, 100→0. `combine(highpass(), lowpass())(20)` = 1 y `(0.65)` = 0.5. Parámetros inválidos lanzan error. Tolerancia 1e-12 | — |
| U3 | `snrDb` | Referencia `[1,1]` contra `[1.1,0.9]` → 20 dB (±1e-9). Señales idénticas → `Infinity`. Longitudes distintas lanzan error | — |
| U4 | **Notch sintético (F2-3)** | `x = sin(2π·1.2t) + 0.5·sin(2π·60t)`, 10 s (3600 muestras). Tras `notch()`: `bandMax(59–61)` baja **más de 95 %** y `bandMax(1.0–1.4)` cambia **menos de 2 %** | baja 99.7 %; cambio 5e-11 |
| U5 | **Transición suave (sin Gibbs)** | Con la señal de U4 filtrada, `max |y − sin(2π·1.2t)|` en el **interior** (de la muestra 360 a la 3240, es decir, sin el primer y el último segundo) es menor a **0.05** (5 % de la amplitud) | 0.026 |
| U6 | DC | (a) Constante 3 con 1024 muestras y `highpass()` → todas las muestras con `|y| < 1e-9`. (b) `s = sin(2π·5t)` con 1000 muestras: `highpass()` aplicado a `3 + s` coincide con `highpass()` aplicado a `s` (error máximo < 1e-9); el offset se elimina por completo. (c) Con `() => 1`, la salida de `3 + s` tiene la misma media que la entrada (±1e-9) | (a) 0; (c) 3.0030 = 3.0030 |

**Precisión sobre U5:** en el primer y el último segundo hay un artefacto de borde (error de hasta 0.43 en la muestra extrema). Se debe a que el reflejo de la señal crea un quiebre de pendiente en la unión, y eso no es fenómeno de Gibbs. Por eso el criterio se mide en el interior. **Consecuencia para la Fase 4:** filtrar el registro completo y evitar mostrar el primer y el último segundo del resultado filtrado.

### 2.2 `web/src/dsp/filters.real.test.js`: datos reales y SNR (5 pruebas)

Carga `100.json`, `noise_bw.json`, `noise_ma.json` y `noise_em.json` con `readFileSync(new URL("../../public/data/<n>.json", import.meta.url))` (campo `.samples`). Usa `mixSignal` de `./noise.js`. Cada prueba imprime con `console.log` una línea `SNR <filtro>: antes X dB, después Y dB, mejora Z dB`.

| # | Prueba | Referencia justa | Criterio | Prototipo |
|---|---|---|---|---|
| R1 | **Notch con 60 Hz real (F2-3, F2-6)** | ECG 100 original | `noisy = mixSignal(ecg, {}, {powerline: 0.3}, 360)`, `y = spectralFilter(noisy, 360, notch())` → `snrDb(ecg, y) − snrDb(ecg, noisy) ≥ 10` dB | 4.74 → 33.04 (+28.3) |
| R2 | **Pasa altas con `bw` (F2-4, F2-6)** | `ref = spectralFilter(ecg, 360, highpass())` (el ECG 100 también tiene deriva) | `gains = {bw: 1}` → mejora `≥ 10` dB | −11.01 → 12.15 (+23.2) |
| R3 | **Pasa bajas con `ma` (F2-5, F2-6)** | `ref = spectralFilter(ecg, 360, lowpass())` | `gains = {ma: 1}`. (a) La potencia del ruido residual por encima de 45 Hz baja **más de 99 %**: residual antes = `noisy − ecg`, después = `y − ref`, medida con `amplitudeSpectrum` sin ventana, sumando `amps²` en `freqs > 45`. (b) `snrDb` después **≥** antes | (a) 99.94 %; (b) 5.81 → 6.01 (+0.2) |
| R4 | Tres filtros juntos, todos los ruidos | `ref = spectralFilter(ecg, 360, combine(highpass(), lowpass(), notch()))` | `gains = {bw:1, ma:1, em:1, powerline:0.3}` → SNR después > antes; ambas finitas | −14.60 → −5.36 |
| R5 | Tiempo (para decidir si la Fase 4 necesita Web Worker) | — | Mediana de 3 ejecuciones de `spectralFilter` sobre 108000 muestras con `combine(...)`. Se **imprime** en ms y solo se exige `< 1000` ms, porque depende de la máquina. El valor impreso se compara con 100 ms en el reporte | 22–41 ms |

**Hallazgo de R3, que va a la exposición:** en el ruido `ma` de NSTDB solo el **2.1 %** de la potencia está por encima de 40 Hz. El pasa bajas elimina el 99.9 % de esa parte, pero la SNR mejora apenas 0.2 dB, porque el ruido muscular real se solapa con la banda del ECG. Por eso "el ruido `ma` se reduce visiblemente" (F2-5) se verifica con la potencia por encima de 45 Hz, no con la SNR total. Bajar el corte a 15 Hz sube la mejora a +2 dB, pero deforma el QRS (−1.1 dB contra el ECG original). Es un buen ejemplo del compromiso para la teoría; no se cambia el valor por defecto de 40 Hz.

R4 tampoco llega a SNR positiva porque `em` (movimiento de electrodos) está dentro de la banda del ECG. Esto también se documenta; no es un fallo.

## 3. Criterios de aceptación de la fase

1. `cd web && npm test` → **30 pruebas, 0 fallos** (19 anteriores + 6 U + 5 R).
2. U1: error de identidad < 1e-9.
3. F2-3: pico de 60 Hz sintético baja > 95 % (U4); SNR real mejora ≥ 10 dB (R1).
4. F2-4: SNR mejora ≥ 10 dB con `bw` contra una referencia justa (R2).
5. F2-5: potencia de `ma` por encima de 45 Hz baja > 99 % (R3a).
6. F2-6: la salida de `npm test` muestra una línea con la SNR antes y después de cada filtro (R1–R4).
7. U5: error interior < 0.05.
8. R5 impreso; si supera 100 ms, se anota para la Fase 4 (Web Worker).
9. `git status` solo muestra `filters.js`, `filters.test.js` y `filters.real.test.js` nuevos, además del plan y `ROADMAP.md` (lo edita el planner).
10. `npm run build` sin errores.

## 4. Reparto (sin archivos compartidos)

- **builder_1:** `filters.js` y `filters.test.js` (U1–U6). Es el primero en la cadena.
- **builder_2:** `filters.real.test.js` (R1–R5). Escribe contra el contrato de la sección 1 y ejecuta cuando `filters.js` exista. Si una prueba R falla por un defecto de `filters.js`, se lo reporta al planner; **no** edita `filters.js`.
- **planner:** verificación, marcar F2-3 a F2-6 en `ROADMAP.md` y commit tras la aceptación.

## Rollback

Borrar los 3 archivos nuevos; no afectan código existente.
