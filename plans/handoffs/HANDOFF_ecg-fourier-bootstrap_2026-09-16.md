# Arranque del proyecto "Del latido al espectro": Fourier aplicado a ECG (repo, datos, FFT, escena base, roadmap)

**Date:** 2026-09-16
**Status:** COMPLETED (Fase 0 del ROADMAP, salvo F0-6 subir a GitHub)
**Bead(s):** none (`bd` no está instalado en esta máquina)
**Epic:** Proyecto universitario de Análisis de Fourier (área asignada: medicina)
**Chain:** `standalone-040a42b2` seq `1`
**Parent:** `none — first in chain`
**Prior chain:** none — first in chain

---

## Reference Documents

- `ROADMAP.md` — hoja de ruta maestra: 45 tareas con ID (F0-x … F5-x, X-x), rol, estado y criterio de "hecho". **Es la fuente de verdad de las tareas.**
- `README.md` — cómo ejecutar la app, pruebas y regenerar datos; tabla de datasets y referencias.
- `docs/teoria.md`, `docs/investigacion.md`, `docs/referencias.md` — esqueletos con secciones y comentarios `<!-- F1-x -->` para completar.
- No hay `CLAUDE.md` en el repo.

## The Goal

El usuario (estudiante universitario, escribe en español) tiene un proyecto de curso de Análisis de Fourier cuyos requerimientos son: (1) investigar aplicaciones de Fourier, (2) implementar una aplicación en un desarrollo, (3) exponerlo. Las pistas del profesor fueron "ondas de radio, transformadas de Fourier, realizar una aplicabilidad". Al equipo le asignaron el **área de medicina**. Se eligió el **electrocardiograma (ECG)** como aplicación principal porque hay datos reales gratuitos (PhysioNet) y Fourier es central (filtrado de ruido por bandas, frecuencia cardiaca, HRV). El producto final es una **web interactiva en Three.js, bonita y explicativa**, llamada "Del latido al espectro", organizada en 5 escenas, más un documento de investigación y una exposición con demo en vivo y video de respaldo.

## Where We Are

- Repo git local creado en `D:\Proyectos\UD.AnalisisFourier.ECG`, rama `main`, 1 commit (`64817cd`). **Sin remoto**: no está en GitHub (tarea F0-6 pendiente de decisión del usuario: público/privado y nombre).
- Nombre de carpeta sigue la convención del usuario en `D:\Proyectos`: prefijo `UD.` para proyectos universitarios (p. ej. `UD.Lab2.TeoriaInformacion`, `UD.ProyectoDeGrado.GitCol-Learning`).
- `data/export_records.py` descarga de PhysioNet con `wfdb` (sin descargar la base completa, usa `pn_dir`) y exporta JSON a `web/public/data/`: ECG `100.json`, `208.json` (mitdb) y ruido `noise_bw.json`, `noise_ma.json`, `noise_em.json` (nstdb). 300 s, canal 0, 360 Hz, 108000 muestras cada uno. **Ya ejecutado; los JSON están commiteados.**
- `data/generate_fft_fixtures.py` genera `web/src/dsp/fixtures/numpy_fft.json` con 3 casos de referencia de `numpy.fft.fft`. Ya ejecutado y commiteado.
- `data/requirements.txt`: `wfdb>=4.1`, `numpy>=1.26`, `scipy>=1.11`. Instalado en `.venv/` (ignorado por git): wfdb 4.3.1, numpy 2.5.3, scipy 1.18.1.
- `web/src/dsp/fft.js` (95 líneas): FFT iterativa radix-2 con inversión de bits, en sitio sobre `re`/`im`. Exporta `isPowerOfTwo`, `nextPowerOfTwo`, `fft`, `ifft`, `amplitudeSpectrum`.
- `web/src/dsp/fft.test.js`: 7 pruebas con `node:test` → **7/7 pasan** (`npm test`, ~198 ms).
- `web/src/scenes/signalSpectrumScene.js` (181 líneas): escena Three.js con ECG en el tiempo arriba (línea roja, ventana deslizante de 8 s en tiempo real) y espectro 0–100 Hz abajo como `InstancedMesh` de barras azules, marcador amarillo discontinuo en 60 Hz, `OrbitControls`, grid y niebla.
- `web/src/main.js` (43 líneas): carga JSON con `fetch` + caché `Map`, selector de registro 100/208, checkbox "Añadir interferencia de 60 Hz", panel con estadísticas.
- `web/index.html` + `web/src/style.css`: panel flotante con blur, paleta oscura (`--bg #07090f`, `--accent #ff4d6d`), responsive (`width: min(300px, calc(100vw - 32px))`).
- `npm run build` funciona (739 ms) con aviso de chunk >500 kB (es Three.js; no es un error).
- **Verificado en el navegador (pestaña Browser pane):** registro 100 → pico dominante **1.23 Hz** (≈74 lpm), resolución **0.088 Hz**, sin errores de consola. Con interferencia → pico dominante **60.03 Hz**, señal visiblemente cubierta de ruido.
- `ROADMAP.md` escrito: Fase 0 marcada hecha (F0-1 a F0-5), F0-6 pendiente; fases 1–5 y extras pendientes; columna "Quién" vacía (no se sabe el tamaño del equipo).
- `.gitattributes` con `* text=auto eol=lf` y `*.json -diff` (se añadió tras ver warnings LF→CRLF en Windows).
- `.gitignore`: `node_modules/`, `dist/`, `.venv/`, `__pycache__/`, `*.pyc`, `.vscode/`, `.idea/`, `.DS_Store`.
- Config de preview del Browser pane en **`D:\Proyectos\.claude\launch.json`** (fuera del repo), nombre `fourier-ecg-web`, `npm run dev --prefix D:/Proyectos/UD.AnalisisFourier.ECG/web -- --port 5173 --strictPort`. El servidor dev quedó corriendo en el puerto 5173 durante la sesión.
- Aún **no implementado**: mezcla de ruido real, ventanas, filtros, detector de latidos, HRV, sistema de escenas, escenas 1/2/4/5, serie de Fourier animada, teoría escrita.

## What We Tried (Chronological)

1. **Primera idea: radio con antenas en Three.js ("Del aire al espectro").** Hipótesis del usuario: quería Three.js + antenas + señales, pero dudaba de que fuera "algo real". Se propuso: emisoras AM en distintas frecuencias, receptor que capta la mezcla, FFT, filtro pasa banda para "sintonizar" con Web Audio API, extra RTL-SDR. Resultado: **descartada** en el siguiente mensaje porque al equipo le asignaron el **área de medicina**. Lo reutilizable: la metáfora "los electrodos son las antenas del cuerpo" y que la interferencia de 60 Hz es literalmente una onda externa.
2. **Balanzas inteligentes (bioimpedancia) como aplicación médica.** El usuario preguntó si aplicaban. Análisis: BIA inyecta corriente alterna; a baja frecuencia (~5 kHz) no cruza membranas celulares (agua extracelular) y a alta (200–500 kHz) sí; equipos multifrecuencia usan señales multitono + FFT. Algunas Withings miden pulso por balistocardiografía (pico del espectro). **Limitación:** balanzas baratas miden a una sola frecuencia (50 kHz) y las métricas salen de ecuaciones de regresión (edad/altura/sexo), no de Fourier; y no hay datos reales accesibles. Resultado: **relegada a extra X-3** y a ficha de investigación F1-7.
3. **ECG como aplicación principal.** Elegido por el usuario ("con el tema de que ECG tiene datos perfecto"). Fourier es central: 60 Hz, deriva de línea base <0.5 Hz, ruido muscular >40 Hz, FC 1–2 Hz, HRV en bandas LF/HF.
4. **Estructura con Python para datos + JS para matemáticas.** Python solo exporta a JSON y genera referencias; la FFT y el procesamiento se programan en JS para que el equipo demuestre que entiende el algoritmo. Funcionó: pruebas contra NumPy con tolerancia 1e-9 pasan.
5. **Primer intento de `preview_start` con `.claude/launch.json` dentro del repo** → error: el Browser pane busca `launch.json` en `D:\Proyectos\.claude\` (el cwd original de la sesión), no en el repo. Solución: se movió a `D:\Proyectos\.claude\launch.json` usando `npm --prefix` con ruta absoluta y se borró la copia del repo.
6. **Comentario incorrecto en `fft.js`:** se escribió "algoritmo de Cox-de Boor" (eso es de B-splines). Corregido antes del commit a "FFT iterativa radix-2 con inversión de bits".
7. **Warnings LF→CRLF al hacer `git add`** en Windows → se añadió `.gitattributes` (`eol=lf`) antes del commit inicial.

## Key Decisions

- **ECG sobre balanzas inteligentes y sobre radio.** Radio descartada por el área asignada (medicina). Balanzas descartadas como tema principal porque Fourier es marginal en balanzas comerciales y no hay datos. ECG: datos reales y Fourier en el centro.
- **Datos de PhysioNet, no sensor propio.** Registros MIT-BIH 100 (normal) y 208 (arritmia). El sensor AD8232 + ESP32 queda como extra X-2 (el usuario nunca respondió si tienen sensor). Advertencia de seguridad ya documentada: laptop con batería, desconectada del cargador.
- **Ruido real de NSTDB en vez de ruido sintético** para `bw`, `ma` y `em`. **La interferencia de 60 Hz sí es sintética**, porque MIT-BIH está bastante limpio de red eléctrica. Esto debe decirse con honestidad en la exposición.
- **60 Hz** (confirmado por el usuario: "somos 60 Hz").
- **FFT propia en JS verificada contra NumPy**, en lugar de usar `AnalyserNode` de Web Audio o una librería. Rechazado: usar solo una librería (no demuestra comprensión).
- **Pruebas con `node:test`** (sin Vitest/Jest) para no añadir dependencias.
- **JSON commiteado** (~3.3 MB en total) para que los compañeros no necesiten Python. Rechazado: generarlos en cada clon.
- **300 s por registro**: es la duración estándar de HRV de corto plazo (5 min) y mantiene cada JSON en ~0.65–0.70 MB. Rechazado: el registro completo de 30 min (~5 MB por archivo).
- **Filtrado planeado en el dominio de la frecuencia** (FFT → modificar bins → FFT inversa) porque es lo más demostrativo de Fourier; un filtro IIR clásico queda como comparación opcional F2-11.
- **Alcance fuera:** sin diagnóstico automático ni IA; "no es un dispositivo médico".
- **Estructura de la app en 5 escenas** (corazón 3D → señal con ruido → espectro → filtros → diagnóstico), más serie de Fourier animada con círculos como introducción (F3-7).
- **Roles del equipo:** TEO (teoría), DSP (datos y matemáticas), VIS (Three.js), INT (integración y exposición). Personas sin asignar.

## Evidence & Data

### Verificación en el navegador (registro 100, ventana de 8 s)

| Estado | Pico dominante | Interpretación |
|---|---|---|
| Sin interferencia | 1.23 Hz | ≈ 73.8 lpm |
| Con interferencia 60 Hz (amplitud 0.3 mV) | 60.03 Hz | Bin 683 × 0.0879 Hz |
| Resolución espectral | 0.088 Hz | fs / N = 360 / 4096 (2880 muestras rellenadas a 4096) |
| Nyquist | 180 Hz | fs / 2 |

### Validación cruzada de la frecuencia cardiaca con las anotaciones

| Registro | Latidos anotados en 300 s | FC media (latidos × 60 / 300) | Pico FFT observado |
|---|---|---|---|
| 100 | 371 (`N` y `A`) | 74.2 lpm | 1.23 Hz = 73.8 lpm ✅ coinciden |
| 208 | 518 | 103.6 lpm | no medido |

### Composición de latidos del registro 208 (primeros 300 s)

| Símbolo | Significado | Cantidad |
|---|---|---|
| `N` | Normal | 278 |
| `V` | Extrasístole ventricular | 168 |
| `F` | Fusión de latido ventricular y normal | 72 |

**Implicación:** solo 278 de 518 latidos son normales. La HRV del 208 debe calcularse con intervalos NN (excluyendo `V` y `F`), o dará valores sin sentido.

### Definición del proyecto acordada con el usuario

| Entregable | Contenido |
|---|---|
| Investigación | Teoría de Fourier + aplicaciones en medicina: ECG, resonancia magnética, bioimpedancia, EEG, ultrasonido Doppler |
| Aplicación web | Recorrido interactivo en Three.js con datos de PhysioNet |
| Exposición | Diapositivas, demo en vivo y video de respaldo |

Escenas acordadas (texto mostrado al usuario, reflejado en F3-2 a F3-6):
1. **El corazón:** corazón o torso 3D con electrodos y la señal viajando.
2. **La señal con ruido:** ECG real + ruido real.
3. **El espectro:** señal descompuesta en frecuencias, en 3D; cada ruido es una zona reconocible.
4. **Los filtros:** activar cada filtro y ver cambiar señal y espectro a la vez.
5. **Diagnóstico:** FC, HRV, normal (100) vs arritmia (208).
- Intro opcional: serie de Fourier con círculos que dibujan un latido (F3-7).

Orden de conceptos para la exposición: serie de Fourier → transformada continua → transformada discreta → FFT (por qué es rápida) → muestreo y Nyquist → resolución en frecuencia → ventanas y fuga espectral → filtrado en frecuencia → HRV.
Guion: problema → teoría → aplicaciones → demo → conclusiones.

### Aplicaciones investigadas en la conversación (material para F1-7)

| Aplicación | Uso de Fourier (resumen dado al usuario) |
|---|---|
| Radio AM/FM, SDR | Separar emisoras por frecuencia, filtro pasa banda |
| WiFi, 4G, 5G (OFDM) | Datos en muchas subportadoras con FFT |
| Ecualizadores, cancelación de ruido | Manipular bandas |
| Shazam | Huella espectral |
| MP3 / JPEG (DCT) | Descartar frecuencias poco perceptibles |
| Resonancia magnética | Reconstrucción con transformada inversa |
| Bioimpedancia (balanzas) | Varias frecuencias: 5 kHz agua extracelular, 200–500 kHz agua total; multitono + FFT |
| Balistocardiografía (algunas Withings) | Pulso como pico del espectro de la vibración del cuerpo |
| ECG | 60 Hz, línea base, ruido muscular, FC, HRV |
| Sismología, astronomía | Análisis de vibraciones y señales |

Extras con costo: sensor AD8232 + Arduino/ESP32 ≈ 10 USD; RTL-SDR ≈ 30 USD (ya no aplica, era de la idea de radio).

### Rango de la señal del registro 100
- Derivación `MLII`, unidades `mV`, mínimo −0.695 mV, máximo 1.245 mV.

### Archivos de datos

| Archivo | Tamaño | Muestras | Origen |
|---|---|---|---|
| `web/public/data/100.json` | 704 550 B | 108 000 | mitdb |
| `web/public/data/208.json` | 690 430 B | 108 000 | mitdb |
| `web/public/data/noise_bw.json` | 642 529 B | 108 000 | nstdb |
| `web/public/data/noise_em.json` | 642 490 B | 108 000 | nstdb |
| `web/public/data/noise_ma.json` | 648 309 B | 108 000 | nstdb |
| `web/src/dsp/fixtures/numpy_fft.json` | — | 3 casos | numpy |

Formato ECG: `{name, source, description, fs, lead, units, samples[], beats[{sample, symbol}]}`. Formato ruido: `{name, source, description, fs, units, samples[]}`. Muestras redondeadas a 4 decimales.

### Pruebas (`cd web && npm test`)

| # | Prueba | Resultado |
|---|---|---|
| 1 | fft = numpy: `ruido_aleatorio_1024` (seed 42) | ✅ tol 1e-9 |
| 2 | fft = numpy: `senoide_60hz_mas_1hz` (N=1024, fs=360) | ✅ |
| 3 | fft = numpy: `impulso_16` (impulso en índice 3) | ✅ |
| 4 | `ifft(fft(x)) = x` | ✅ |
| 5 | `amplitudeSpectrum` pico en 60 Hz ±0.5, amplitud >0.6 (720 muestras → 1024) | ✅ |
| 6 | rechaza N no potencia de 2 | ✅ |
| 7 | `nextPowerOfTwo(1, 720, 1024)` = 1, 1024, 1024 | ✅ |

Total: 7 pass, 0 fail, ~198 ms.

### Entorno

| Herramienta | Versión |
|---|---|
| Node.js | 22.19.0 |
| npm | 11.6.2 |
| Python | 3.13.14 (Microsoft Store; `py` no existe, usar `python`) |
| git | 2.51.0.windows.1 |
| three | 0.186.0 |
| vite | 8.3.0 |
| SO | Windows 11 Home, shells Git Bash y PowerShell 5.1 |

### Commits

| Hash | Mensaje |
|---|---|
| `64817cd` | Estructura inicial: datos PhysioNet, FFT propia con pruebas y escena base |

### Bandas de frecuencia de referencia (para filtros y HRV)

| Componente | Banda |
|---|---|
| Deriva de línea base (respiración) | < 0.5 Hz |
| Frecuencia cardiaca | 1–2 Hz |
| Ruido muscular | > 40 Hz |
| Red eléctrica | 60 Hz |
| HRV LF | 0.04–0.15 Hz |
| HRV HF | 0.15–0.4 Hz |

## Code Analysis

- **`fft.js / transform(re, im, inverse)`** (privada): valida longitudes iguales y potencia de 2; paso 1 inversión de bits con swaps; paso 2 bucle `size = 2..n`, ángulo `sign * 2π / size` con `sign = -1` directa y `+1` inversa; la inversa divide por N. **Convención idéntica a NumPy** (directa sin escalar, inversa con 1/N).
- **`amplitudeSpectrum(signal, fs)`** → `{freqs, amps, resolution}`: rellena con ceros hasta potencia de 2, devuelve N/2 bins; escala `1/len` para DC y `2/len` para el resto, usando la longitud **original** (no la rellenada), de modo que una senoide de amplitud A da un pico cercano a A (menor por fuga espectral si no cae exacto en un bin; con 720→1024 fue >0.6). **No aplica ventana** (F2-2 pendiente).
- **Constantes de la escena:** `WINDOW_SECONDS = 8`, `MAX_FREQ = 100`, `WIDTH = 12`, `SPECTRUM_INTERVAL = 0.1` s. Barras: `barCount = freqs.findIndex(f => f > 100)` ≈ 1138. Escala vertical de la señal ×1.5; altura de barra normalizada al máximo (sin DC) × 4.
- **`currentWindow()`**: inicio `floor(elapsed * fs) % (len − windowSamples)`, suma 60 Hz con amplitud **0.3 mV** en fase continua usando el índice absoluto, **resta la media (DC)**. Crea un `Float64Array(2880)` **en cada frame** → asignación de memoria por frame (a revisar en F3-8).
- **Olor de código:** `updateSignal(window)` y `updateSpectrum(window)` usan un parámetro llamado `window` que **oculta** el global `window`. Funciona, pero conviene renombrar a `win`/`segment` al refactorizar.
- **API de la escena:** `createSignalSpectrumScene(canvas)` → `{ setRecord(record), setPowerline(bool), onStats(fn) }`; `onStats` recibe `{peakHz, resolution}`. `setRecord` recrea la línea y el `InstancedMesh`.
- **`main.js`**: `fetch(\`${import.meta.env.BASE_URL}data/${name}.json\`)` (preparado para publicar en subruta, p. ej. GitHub Pages).
- **`export_records.py`**: `BEAT_SYMBOLS = set("NLRBAaJSVrFejnE/fQ?")`; usa `wfdb.rdheader`, `rdrecord(..., sampto=n, channels=[0])`, `rdann(..., "atr", sampto=n)`. Constantes `ECG_RECORDS` y `NOISE_RECORDS` son diccionarios nombre → descripción: para añadir registros basta con agregar entradas.

## Files Changed

### Código fuente
- `web/src/dsp/fft.js` — FFT/iFFT propias y espectro de amplitud.
- `web/src/scenes/signalSpectrumScene.js` — escena base tiempo + espectro 3D + marcador 60 Hz.
- `web/src/main.js` — carga de datos, UI, estadísticas.
- `web/index.html` — panel con selector y checkbox.
- `web/src/style.css` — tema oscuro y panel.

### Pruebas
- `web/src/dsp/fft.test.js` — 7 pruebas con `node:test`.
- `web/src/dsp/fixtures/numpy_fft.json` — vectores de referencia de NumPy.

### Scripts de datos
- `data/export_records.py` — exportación PhysioNet → JSON.
- `data/generate_fft_fixtures.py` — fixtures de NumPy.
- `data/requirements.txt` — dependencias Python.

### Datos
- `web/public/data/{100,208,noise_bw,noise_ma,noise_em}.json`.

### Documentación
- `ROADMAP.md`, `README.md`, `docs/teoria.md`, `docs/investigacion.md`, `docs/referencias.md`.

### Configuración
- `web/package.json` — scripts `dev`, `build`, `preview`, `test`; `three ^0.186.0`, `vite ^8.3.0`.
- `web/package-lock.json`, `.gitignore`, `.gitattributes`.
- Fuera del repo: `D:\Proyectos\.claude\launch.json` (preview del Browser pane).

## User Feedback & Preferences (REQUIRED — never omit)

- Escribe en **español** y espera respuestas en español.
- Le gusta **Three.js**, quiere algo **"bien bonito" y explicativo** con señales; reconoce que es "más un gusto que algo real", así que valora que la parte visual esté justificada técnicamente.
- El **área asignada es medicina**; propuso por su cuenta ECG y balanzas inteligentes.
- Eligió ECG **porque tiene datos** ("con el tema de que ECG tiene datos perfecto").
- Confirmó **60 Hz**.
- Pidió crear el repo **en `D:\Proyectos`** y **empezar una hoja de ruta de tareas**.
- Trabaja **en equipo** ("se nos pide", "nos dieron"), así que los entregables deben servir para repartir trabajo.
- Intentó `/remote-control`, que no está disponible en la app de escritorio; se le explicaron los requisitos, pero no pidió activarlo.
- Usa `/handoffplan` para cerrar sesiones: prefiere que la siguiente sesión **ejecute directamente** sin re-explorar.
- **Nunca respondió:** fecha de entrega, número de integrantes, si piden informe escrito, si tienen sensor, visibilidad/nombre del repo en GitHub.

## Where We're Going

1. **F2-1 + F2-2:** `web/src/dsp/noise.js` (mezcla ECG + ruido NSTDB + 60 Hz con intensidades) y ventana de Hann, con pruebas.
2. **F2-3 a F2-6:** `web/src/dsp/filters.js` con filtros en el dominio de la frecuencia (60 Hz, pasa altas 0.5 Hz, pasa bajas 40 Hz) y métrica SNR, con pruebas numéricas.
3. **F2-7 a F2-9:** `web/src/dsp/heart.js` detector de picos R validado contra `beats` (>95 % en 100), FC por dos métodos, HRV con intervalos NN.
4. **F3-1 + F3-3 a F3-5:** sistema de escenas y conectar ruido y filtros a la visualización (refactorizar la escena base).
5. **F2-10:** `data/validate_dsp.py` que compara filtros y HRV con `scipy`.
6. **F0-6** cuando el usuario decida nombre y visibilidad del repo en GitHub.

## Risks & Blockers

- **Filtros "ladrillo" en frecuencia** (poner bins a cero de golpe) producen oscilaciones (fenómeno de Gibbs) alrededor de los QRS. Mitigación: transiciones suaves (coseno) y filtrar el registro completo, no la ventana de 8 s.
- **HRV del registro 208** con 240 latidos ectópicos de 518 (`V` + `F`): hay que usar solo intervalos NN.
- **Rendimiento:** la escena asigna un arreglo por frame y recalcula FFT cada 0.1 s; con filtros y más escenas puede bajar de 60 fps en la laptop de exposición.
- **Decisiones del usuario pendientes** bloquean F0-6 (GitHub), fechas y asignación de personas.
- `python` es de Microsoft Store; `py` no existe. Usar `.venv/Scripts/python`.

## Open Questions

- Fecha de entrega y tamaño del equipo (para poner fechas y asignar la columna "Quién").
- ¿Piden informe escrito? ¿Formato APA o IEEE?
- ¿Tienen sensor AD8232? (define si X-2 es viable).
- Nombre y visibilidad del repo en GitHub.

## Quick Start for Next Session

```bash
# Restaurar contexto
cat plans/handoffs/HANDOFF_ecg-fourier-bootstrap_2026-09-16.md
cat plans/handoffs/PLAN_ecg-fourier-bootstrap_2026-09-16.md

# Documento maestro de tareas
cat ROADMAP.md

# Archivos clave
web/src/dsp/fft.js
web/src/dsp/fft.test.js
web/src/scenes/signalSpectrumScene.js
web/src/main.js
data/export_records.py

# Datos
web/public/data/100.json   # 371 latidos anotados, ~74 lpm
web/public/data/noise_bw.json

# Verificar estado (debe dar 7 pass)
cd web && npm test

# Siguiente acción
# Crear web/src/dsp/noise.js + noise.test.js (F2-1)
```
