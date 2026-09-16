# Fase 5 · Validación cruzada con Python/scipy (F2-10)

**Plan maestro:** `plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md`, sección "Phase 5".
**Estado inicial:** commit `f892792` (Fases 1–4 aceptadas). `cd web && npm test` → 48/48.
**Alcance:** solo archivos nuevos de verificación. No se modifica el código de la app ni el DSP.
**Entorno:** `.venv/Scripts/python` (scipy 1.18.1, numpy 2.5.3); Node 22.

Todos los números de "prototipo" salen de scripts ejecutados con los datos reales antes de escribir este plan.

---

## Hallazgos del prototipo que definen los criterios

1. **HRV con el mismo método.** `scipy.signal.periodogram` con la misma interpolación, la misma ventana Hann simétrica y el mismo `nfft` reproduce LF, HF, LF/HF, SDNN y RMSSD de `hrv.js` con error relativo de ~1e-12. Es una **validación exacta de la implementación**.
2. **LF/HF contra Welch** (método independiente que pide el maestro, ±15 %). Depende de los parámetros, y se documenta con honestidad:

   | Configuración de Welch | LF/HF 100 (JS 0.03636) | LF/HF 208 (JS 3.573) |
   |---|---|---|
   | `nperseg=512` (128 s), suma rectangular de la banda | 0.03432 (−5.6 %) ✓ | 3.741 (+4.7 %) ✓ |
   | `nperseg=512`, integración trapezoidal | 0.03040 (−16.4 %) ✗ | 3.526 (−1.3 %) |
   | `nperseg=256` (64 s), suma rectangular | 0.04181 (+15.0 %) límite | 3.228 (−9.6 %) |

   **Se elige `nperseg=512`** por un criterio fisiológico, no porque sea la que pasa: la Task Force de HRV (1996) recomienda al menos 2 min para estimar LF. Además, con 128 s la resolución es de 0.0078 Hz, con unos 14 bins en la banda LF, contra 7 con 64 s. La integración es la **misma suma rectangular** que usa `hrv.js` (`Σ P·df` en `[lo, hi)`), para que la única diferencia sea el método espectral (periodograma frente a Welch). **Las otras dos filas se imprimen como sensibilidad**; no son criterio.

3. **SNR contra filtros IIR de scipy** (`iirnotch(60, Q=30)`, `butter(2, 0.5, highpass)` y `butter(4, 40, lowpass)` con `filtfilt`/`sosfiltfilt`, y la referencia pasada por el mismo filtro, como en la app):
   - **Sobre todo el registro, el notch no es comparable**: JS da 37.5 dB y scipy 46.7 dB. Las dos SNR quedan limitadas por los **transitorios de borde** (el reflejo en JS y el `padlen` en scipy), no por el filtro.
   - **Sin el primer ni el último segundo** (igual que la app, que nunca los muestra):

   | Escenario (ganancias) | 100 JS antes→después | 100 scipy | 208 JS | 208 scipy |
   |---|---|---|---|---|
   | notch (`powerline 0.3`) | 4.68 → 57.24 | 4.68 → 101.28 | 7.03 → 59.57 | 7.03 → 103.60 |
   | highpass (`bw 1`) | −11.00 → 12.15 | −11.01 → 10.64 | −2.14 → 20.23 | −2.02 → 18.76 |
   | lowpass (`ma 1`) | 5.84 → 6.04 | 5.86 → 6.06 | 8.19 → 8.38 | 8.20 → 8.40 |
   | all (`bw, ma, em 1`, `powerline 0.3`) | −14.59 → −5.35 | −14.65 → −5.47 | −6.06 → 2.82 | −6.00 → 2.79 |

   - En el notch, ambos superan **30 dB**: el ruido desaparece y la diferencia es numérica, porque el notch IIR ideal cancela una senoide pura casi por completo. Se trata como saturación.
   - En el pasa altas, JS supera a scipy en 1.5 dB. La transición coseno de 0.5–0.8 Hz quita más deriva que el Butterworth de orden 2 con −3 dB en 0.5 Hz.

4. **FC.** `heartRate(detectRPeaks)` en JS frente a `60/mediana(RR anotados)` en Python:
   - Registro 100: 74.23 frente a 74.10.
   - Registro 208: 105.88 frente a 106.93.

---

## 1. `web/scripts/export_results.mjs` (nuevo, builder_1)

Se ejecuta con `node web/scripts/export_results.mjs` **desde la raíz del repo o desde `web/`**: resuelve todas las rutas con `new URL(..., import.meta.url)`. Escribe `data/results/js_results.json` (crea la carpeta con `mkdirSync(..., { recursive: true })`) e imprime una línea por registro.

Imports: `buildSignal` y `defaultControls` de `../src/pipeline.js`; `mixSignal` de `../src/dsp/noise.js`; `spectralFilter`, `notch`, `highpass`, `lowpass`, `combine` y `snrDb` de `../src/dsp/filters.js`; `detectRPeaks`, `matchBeats`, `heartRate` y `heartRateFromSpectrum` de `../src/dsp/heart.js`; `nnFromAnnotations`, `nnFromPeaks` y `hrv` de `../src/dsp/hrv.js`; `nextPowerOfTwo` de `../src/dsp/fft.js`.

### Escenarios (constante exportada al JSON, fuente única para Python)

```js
const SCENARIOS = {
  notch:    { gains: { powerline: 0.3 },                       filters: { notch: true } },
  highpass: { gains: { bw: 1 },                                filters: { highpass: true } },
  lowpass:  { gains: { ma: 1 },                                filters: { lowpass: true } },
  all:      { gains: { bw: 1, ma: 1, em: 1, powerline: 0.3 },  filters: { notch: true, highpass: true, lowpass: true } },
};
```

### Contrato de `data/results/js_results.json`

Números con precisión completa, sin redondear.

```jsonc
{
  "generatedBy": "web/scripts/export_results.mjs",
  "fs": 360,
  "edgeMarginSamples": 360,
  "scenarios": { /* SCENARIOS tal cual */ },
  "filterParams": {
    "notch": { "f0": 60, "halfWidth": 0.5, "transition": 0.5 },
    "highpass": { "fc": 0.5, "transition": 0.3 },
    "lowpass": { "fc": 40, "transition": 5 }
  },
  "hrvParams": { "interpFs": 4, "window": "hann-symmetric", "lf": [0.04, 0.15], "hf": [0.15, 0.4] },
  "records": {
    "100": {
      "snr": {
        "notch": {
          "full":     { "before": 4.67, "after": 37.52 },   // de buildSignal (lo que muestra la app)
          "interior": { "before": 4.68, "after": 57.24 }    // misma señal, sin las primeras y últimas 360 muestras
        }
        // highpass, lowpass y all con la misma forma
      },
      "detector": { "tp": 371, "fp": 0, "fn": 0, "sensitivity": 1, "ppv": 1 },
      "heartRate": { "peaks": 74.23, "spectrum": 74.16 },
      "hrvAnnotations": {
        "count": 362, "beatsUsed": 367, "sdnn": 25.37, "rmssd": 25.96, "lf": 16.18, "hf": 444.93, "lfHf": 0.03636,
        "nInterp": 1194, "nfft": 2048
      },
      "hrvDetector": { "count": 364, "sdnn": 27.52, "rmssd": 30.09, "lf": 40.50, "hf": 513.16, "lfHf": 0.0789 }
    },
    "208": { /* misma forma */ }
  }
}
```

- `snr.full`: `buildSignal(record, noises, controls)` con `controls = defaultControls()` más el escenario.
- `snr.interior`: `mixSignal` y `spectralFilter` con las mismas ganancias; la referencia es el ECG filtrado con el mismo `combine(...)` (orden notch, highpass, lowpass, como en `activeGain`). Se aplica `snrDb` a los recortes `[360, len − 360)` de la referencia y de la señal.
- `nInterp = floor((tEnd − t0)·4) + 1` y `nfft = nextPowerOfTwo(nInterp)`, calculados a partir de `nnFromAnnotations`. Así Python usa exactamente el mismo tamaño.

## 2. `data/validate_dsp.py` (nuevo, builder_2)

Ejecución: `.venv/Scripts/python data/validate_dsp.py`. Lee `data/results/js_results.json` y los JSON de `web/public/data/` con rutas relativas a `Path(__file__)`. Si falta `js_results.json`, sale con código 2 y el mensaje "Ejecuta primero: node web/scripts/export_results.mjs".

Qué calcula, por registro (`100` y `208`):

1. **SNR (scipy):**
   - Mezcla con `ecg + Σ gains[k]·noise_k + gains.powerline·sin(2π·60·i/fs)` usando **`scenarios` del JSON**.
   - Filtros:
     - `b, a = iirnotch(60, 30, fs)` y `filtfilt(b, a, x)`.
     - `sosfiltfilt(butter(2, 0.5, "highpass", fs=fs, output="sos"), x)`.
     - `sosfiltfilt(butter(4, 40, "lowpass", fs=fs, output="sos"), x)`.
     - En `all` se aplican en el orden notch → highpass → lowpass.
   - Referencia: el ECG pasado por el mismo filtro. SNR en el interior `[360, len − 360)`.
2. **HRV con el mismo método (periodograma):**
   - Pares N→N de las anotaciones (`symbol == "N"` en el latido y el anterior).
   - `times = sample/fs` del segundo latido; `N = floor((tEnd − t0)·4) + 1`; `y = np.interp(t0 + arange(N)/4, times, rr)`; restar la media.
   - `periodogram(y, fs=4, window=windows.hann(N, sym=True), nfft=nfft, detrend=False, scaling="density")`.
   - `lf`/`hf` = `P[(f ≥ lo) & (f < hi) & (f > 0)].sum()·df·1e6`.
   - `sdnn = std(rr, ddof=1)·1000` y `rmssd = sqrt(Σdiff²/(n−1))·1000`.
   - Comprobar que `N` y `nfft` coinciden con `nInterp` y `nfft` del JSON.
3. **LF/HF con Welch (método independiente):**
   - Misma `y`; `welch(y, fs=4, window="hann", nperseg=min(512, N), noverlap=None, detrend="constant")`.
   - Bandas con suma rectangular `P[(f ≥ lo) & (f < hi)].sum()·df·1e6`.
   - Imprimir además, como **sensibilidad** y sin criterio: `nperseg=256` con suma rectangular y `nperseg=512` con `np.trapezoid`.
4. **FC de referencia:** `60 / median(diff(samples_de_todos_los_latidos)/fs)`.

### Criterios (el script sale con código 1 si alguno falla, 0 si todos pasan)

| ID | Comparación | Tolerancia | Prototipo |
|---|---|---|---|
| C1 | HRV periodograma: `lf`, `hf`, `lfHf`, `sdnn` y `rmssd` (JS `hrvAnnotations` frente a scipy) | error relativo **< 1e-6** | ~1e-12 |
| C2 | LF/HF: JS frente a Welch con `nperseg=512` | **±15 %** | −5.6 % (100), +4.7 % (208) |
| C3 | SNR interior "antes": JS frente a scipy | **±0.5 dB** | Δ ≤ 0.12 |
| C4 | SNR interior "después": JS frente a scipy | **±3 dB**, o **ambos ≥ 30 dB** (saturación: ruido eliminado) | hp Δ 1.5; lp Δ 0.02; all Δ 0.12; notch ambos > 57 |
| C5 | FC por picos (JS) frente a la mediana de RR anotados (Python) | **±3 lpm** | 0.13 (100), 1.05 (208) |

### Salida

- Tabla en Markdown por stdout **y** guardada en `data/results/validation_table.md`, lista para pegar en `docs/teoria.md`. Una fila por comparación, con: registro, métrica, JS, scipy, diferencia, tolerancia y ✓/✗.
- Una sección "Sensibilidad de Welch" con las 3 configuraciones del hallazgo 2.
- Una sección "Diferencias y causas", con frases fijas:
  - (a) Notch: filtro ideal en frecuencia frente a IIR; ambos eliminan la senoide y la SNR satura.
  - (b) Pasa altas: transición coseno de 0.5–0.8 Hz frente a Butterworth de orden 2 con −3 dB en 0.5 Hz, por eso JS quita más deriva.
  - (c) Bordes: se excluye 1 s por lado porque ambos métodos tienen transitorios (reflejo en JS, `padlen` en `filtfilt`).
  - (d) Periodograma frente a Welch: Welch promedia segmentos de 128 s y reduce la varianza; se eligió 128 s por la recomendación de al menos 2 min para LF.
- Además, `data/results/py_results.json` con los valores de scipy.

## 3. Pruebas y verificación

No se añaden pruebas a `npm test`: es un script de verificación, como dice el maestro. El script **es** la prueba (código de salida).

| # | Comando | Criterio |
|---|---|---|
| E1 | `node web/scripts/export_results.mjs` (desde la raíz) | Código 0; crea `data/results/js_results.json` con el contrato; `records.100.detector.sensitivity === 1` |
| E2 | `cd web && node scripts/export_results.mjs` | Mismo resultado (las rutas no dependen del directorio actual) |
| E3 | `.venv/Scripts/python data/validate_dsp.py` | Código 0; C1–C5 ✓ en 100 y 208; crea `validation_table.md` y `py_results.json` |
| E4 | Borrar temporalmente `js_results.json` y ejecutar E3 | Código 2 con el mensaje indicado (después se regenera con E1) |
| E5 | `cd web && npm test` y `npm run build` | 48/48; build OK (no se tocó la app) |

## 4. Criterios de aceptación de la fase

1. E1–E5 cumplidos.
2. **F2-10:** existe `data/validate_dsp.py`. La tabla muestra:
   - HRV idéntica con el mismo método (C1).
   - LF/HF dentro de ±15 % contra Welch (C2), que es el criterio del maestro.
   - SNR comparables (C3, C4) y FC coherente (C5).
3. Diferencias documentadas con su causa, incluida la sensibilidad de Welch a sus parámetros.
4. `git status`: nuevos `web/scripts/export_results.mjs`, `data/validate_dsp.py`, `data/results/js_results.json`, `data/results/py_results.json` y `data/results/validation_table.md`, además del plan y `ROADMAP.md`. Sin cambios en `web/src/`.
5. `ROADMAP.md`: F2-10 `[x]` (lo marca el planner).

## 5. Reparto (sin archivos compartidos)

- **builder_1:** `web/scripts/export_results.mjs`; genera `data/results/js_results.json` con E1 y E2.
- **builder_2:** `data/validate_dsp.py`; genera `validation_table.md` y `py_results.json` con E3. Puede escribirlo ya contra el contrato de la sección 1. Si E3 falla por un valor del JSON, lo reporta al planner **sin** editar el script de JS.
- **planner:** E1–E5, `ROADMAP.md` y commit tras la aceptación.

## Rollback

Borrar los archivos nuevos; es solo verificación.
