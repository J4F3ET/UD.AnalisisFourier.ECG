# Fase 1 · Mezcla de ruido y ventana de Hann (F2-1, F2-2)

**Plan maestro:** `plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md`, sección "Phase 1".
**Estado inicial:** `cd web && npm test` → 7/7 pasan. Commit `ff1aa28`.
**Alcance:** solo `web/src/dsp/`. No se toca la escena, `main.js` ni `index.html` (eso es la Fase 4).

---

## 1. `web/src/dsp/windows.js` (nuevo)

Sin imports (así `fft.js` puede importarlo sin dependencia circular).

```js
export function hann(n)                // → Float64Array(n)
export function applyWindow(signal, w) // → Float64Array nuevo
```

- `hann(n)`: `w[i] = 0.5 − 0.5·cos(2πi/(n−1))` (Hann simétrica).
  - `n` debe ser un entero ≥ 0; si no, lanza `RangeError`.
  - `hann(0)` → `Float64Array(0)`. `hann(1)` → `[1]` (evita dividir entre 0).
- `applyWindow(signal, w)`: devuelve `out[i] = signal[i]·w[i]`.
  - Acepta `Array` o arreglos tipados.
  - No modifica la entrada.
  - Lanza `Error` si las longitudes son distintas.

## 2. `web/src/dsp/fft.js` (modificar solo `amplitudeSpectrum`)

Firma nueva: `amplitudeSpectrum(signal, fs, options = {})`.

- `options.window` ∈ `undefined | "none" | "hann"`. Cualquier otro valor lanza `Error`.
- **No** desestructurar en una variable llamada `window` (ocultaría el global en el navegador). Usar, por ejemplo, `const windowType = options.window ?? "none"`.
- Con `"hann"`:
  - `w = hann(signal.length)`.
  - Se copia `signal[i]·w[i]` en `re`; el relleno con ceros hasta potencia de 2 no cambia.
  - Escala `1/Σw` para DC y `2/Σw` para el resto (en lugar de `1/len` y `2/len`).
- Sin opción o con `"none"`: el código y los resultados son idénticos a los actuales.
- El valor de retorno no cambia: `{ freqs, amps, resolution }`.
- `fft`, `ifft`, `isPowerOfTwo` y `nextPowerOfTwo` no se tocan.

## 3. `web/src/dsp/noise.js` (nuevo)

```js
export const POWERLINE_HZ = 60;
export function mixSignal(ecg, noises = {}, gains = {}, fs) // → Float64Array
```

- `noises = { bw, ma, em }`: arreglos de muestras (`Array` o tipados). Cualquiera puede faltar.
- `gains = { bw, ma, em, powerline }`: cada ganancia vale 0 por defecto (`gains.bw ?? 0`).
- `fs` es obligatorio y debe ser un número finito > 0; si no, lanza `RangeError`.
- Si una ganancia de `bw`, `ma` o `em` es ≠ 0 y falta su arreglo, lanza `Error` con el nombre del ruido.
- Longitud de salida: el mínimo entre `ecg.length` y la longitud de cada arreglo **presente** en `noises`.
- Cálculo por muestra, con `i` como índice absoluto desde 0 (fase continua, igual que la escena actual):
  `out[i] = ecg[i] + gBw·bw[i] + gMa·ma[i] + gEm·em[i] + gPl·sin(2π·POWERLINE_HZ·i/fs)`.
  - Los términos con ganancia 0 se omiten, así un ruido ausente con ganancia 0 no produce `NaN`.
- No modifica las entradas. No crea arreglos dentro del bucle.

## 4. Pruebas

Todas con `node:test` y `node:assert/strict`, igual que en `fft.test.js`. `fs = 360`. Los datos reales se leen con `readFileSync(new URL("../../public/data/100.json", import.meta.url))`.

### `web/src/dsp/windows.test.js` (6 pruebas)

| # | Prueba | Criterio |
|---|---|---|
| W1 | `hann(5)` | `[0, 0.5, 1, 0.5, 0]` con tolerancia 1e-12 |
| W2 | Casos borde | `hann(0).length === 0`; `hann(1)` = `[1]`; `hann(-1)` y `hann(2.5)` lanzan error |
| W3 | `applyWindow` | `applyWindow([2,2,2,2,2], hann(5))` = `[0,1,2,1,0]`; la entrada no cambia; longitudes distintas lanzan error |
| W4 | **Menos fuga (F2-2)** | Senoide de 60.5 Hz, amplitud 1, 1024 muestras. Para cada espectro (sin ventana y con Hann) se busca `p = argmax(amps)` y se suma `amps[k]` para todo `k` con `|freqs[k] − freqs[p]| > 5`. Criterio: `suma_rect ≥ 10 · suma_hann`. Imprimir las dos sumas con `console.log` (prototipo: 0.540 frente a 0.00042, cociente ≈1285) |
| W5 | Escala con Hann | Senoide de 45 Hz (justo en el bin 128), amplitud 1, 1024 muestras, `{ window: "hann" }` → pico en 45 Hz y amplitud `1 ± 0.01` (prototipo: 1.0000) |
| W6 | Opción inválida | `amplitudeSpectrum(x, 360, { window: "foo" })` lanza error; `{ window: "none" }` da exactamente las mismas `amps` que no pasar opciones |

### `web/src/dsp/noise.test.js` (6 pruebas)

| # | Prueba | Criterio |
|---|---|---|
| N1 | Ganancias en 0 | ECG 100 completo con `noises` = los 3 JSON de ruido y `gains = {}` → la salida es idéntica al ECG (`===` en cada muestra) y su longitud es 108000 |
| N2 | **60 Hz con Hann (criterio del plan)** | Primeras 2880 muestras (8 s) del ECG 100, `gains = { powerline: 0.3 }`, `amplitudeSpectrum(..., { window: "hann" })`. Máximo buscado **en la banda 55–65 Hz**: frecuencia `60 ± 0.1` Hz y amplitud `0.3 ± 0.03`. El pico global no sirve porque, con el ECG real, está en <0.1 Hz (prototipo: 60.03 Hz, 0.2966) |
| N3 | Control sin 60 Hz | Mismo segmento con `gains = {}`: el máximo en 55–65 Hz es < 0.03 (prototipo: 0.0073). Demuestra que el pico viene de la mezcla |
| N4 | Suma lineal de ruido real | ECG en ceros (108000) + `bw` real con `gains = { bw: 1, ma: 0.5 }` → `out[i] = bw[i] + 0.5·ma[i]` con tolerancia 1e-12 en todas las muestras. Además, `out[i]` coincide con `0.3·sin(2π·60·i/360)` para i = 0, 1, 1000 y 107999 en otra llamada con solo `powerline` |
| N5 | Longitud mínima | ECG de 100 muestras y `bw` de 80 → salida de 80; `bw` de 120 → salida de 100 |
| N6 | Errores y constante | `POWERLINE_HZ === 60`; `gains.em = 1` sin `noises.em` lanza error; falta `fs` o `fs = 0` lanza error |

## 5. Criterios de aceptación de la fase

1. `cd web && npm test` → **19 pruebas, 0 fallos**: las 7 originales sin modificar, 6 de ventanas y 6 de ruido.
2. `git diff web/src/dsp/fft.js` solo cambia `amplitudeSpectrum` y añade el import de `hann`.
3. `web/src/dsp/fft.test.js` no se modifica.
4. W4: cociente de fuga ≥ 10 (se espera ≈1000).
5. N2: pico en 60 ± 0.1 Hz con amplitud 0.3 ± 0.03.
6. `cd web && npm run build` sin errores (la escena sigue llamando a `amplitudeSpectrum(signal, fs)`).
7. Solo cambian estos archivos: `windows.js`, `windows.test.js`, `noise.js` y `noise.test.js` (nuevos), y `fft.js`. Después, el planner marca F2-1 y F2-2 como `[x]` en `ROADMAP.md`.
8. El commit de la fase se hace solo después de la aceptación del coordinador.

## 6. Reparto (sin archivos compartidos)

- **builder_1:** `windows.js`, `windows.test.js`, cambios en `fft.js`. Es el primero en la cadena: `noise.test.js` usa la opción de Hann.
- **builder_2:** `noise.js`, `noise.test.js`. Puede escribir el código desde ya con el contrato de la sección 2. N2 y N3 pasan cuando builder_1 termine.
- **planner:** `ROADMAP.md` y la verificación final. Los builders no hacen commit.

## Rollback

Borrar los 4 archivos nuevos y ejecutar `git checkout web/src/dsp/fft.js`.
