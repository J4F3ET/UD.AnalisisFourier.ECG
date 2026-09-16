# Escenas restantes (1 y 5), animación de Fourier y despliegue

**Date:** 2026-09-16
**Status:** PLANNED
**Bead(s):** none (`bd` no instalado)
**Epic:** Proyecto universitario de Análisis de Fourier · "Del latido al espectro"
**Chain:** `standalone-040a42b2` seq `2` (copiado del handoff)
**Context:** Ver `HANDOFF_standalone-040a42b2_multiagent-fases-1-5_2026-09-16.md` para los datos de las 5 fases ya cerradas (DSP completo, escenas 2-4, validación con scipy) y el método de verificación usado.

---

## Problem Statement

El plan técnico anterior (`PLAN_ecg-fourier-bootstrap_2026-09-16.md`) está **100% ejecutado**: ruido, filtros, detector de latidos, HRV y validación cruzada con scipy están todos probados (48/48 pruebas, 30/30 validaciones) y las escenas 2-4 ya conectan ese DSP a una visualización 3D navegable. Lo que falta del `ROADMAP.md` que sigue siendo trabajo de código (no de teoría ni de decisiones del equipo) es: la Escena 1 (corazón/torso con pulso, introductoria), la Escena 5 (diagnóstico: FC, HRV, comparación 100 vs 208, el cierre narrativo), la animación de series de Fourier con círculos (introducción conceptual), tres detalles cosméticos menores que quedaron pendientes de la Fase 4, y publicar la app. Todo el DSP que estas escenas necesitan ya existe y está probado — este plan es puramente de integración y visualización, no de matemáticas nuevas. Ver "Evidence & Data" en el handoff para los números exactos que estas escenas van a mostrar.

## Key Findings

- El pipeline `buildSignal(record, noises, controls, cache)` de `web/src/pipeline.js` ya centraliza mezcla+filtro+SNR; las escenas nuevas deben reutilizarlo, no reimplementar nada. → Fases 2 y 3 de este plan
- `heart.js` y `hrv.js` ya dan sensibilidad 100%/96.1% y HRV validada contra scipy (±15%) en los registros 100 y 208 — la Escena 5 solo necesita *mostrar* estos números, no calcularlos de nuevo. → Fase 2
- El registro 208 tiene una divergencia real y documentada entre LF/HF calculado con anotaciones (3.57) y con el detector automático (0.81), por los latidos ectópicos `F` que pasan el filtro de ±20% de `nnFromPeaks`. Es contenido válido para la Escena 5, no un bug que arreglar primero. → Fase 2
- `createSignalSpectrumScene` fue renombrada a `createSignalSpectrumView` en la Fase 4 y ya no lee `data.samples` directamente ni suma 60 Hz internamente (ver Stale References en el handoff) — cualquier escena nueva debe usar el patrón `pipeline.js` → `setSignal`, no el patrón viejo.
- `sceneManager.js` ya gestiona navegación, transiciones y panel para 3 escenas; su API exacta (`createSceneManager({...})`) no se leyó a fondo en la sesión anterior — es la primera lectura obligatoria de este plan, no asumir su forma.
- Los 3 detalles cosméticos de la Fase 4 (etiqueta al borde del panel, señal sobre etiquetas de banda, "pico dominante" 0.79 Hz residual) son de bajo riesgo y rápidos de corregir; conviene resolverlos antes de sumar más escenas para no acumular deuda visual.
- El costo de `buildSignal` medido en Fase 2 fue 24-40 ms para 108000 muestras — la Escena 5, que probablemente compare 100 y 208 a la vez, debe verificar que seguir sin Web Worker no empeora la fluidez (F3-8, la medición real de fps, sigue pendiente de la laptop física).

## Anti-Goals (What NOT To Do)

- **No recalcular DSP dentro de las escenas nuevas.** `heartRate`, `heartRateFromSpectrum`, `hrv`, `detectRPeaks`, `matchBeats` ya existen y están probados — la Escena 5 los llama, no los reimplementa.
- **No tocar `web/src/dsp/`** en este plan. Ninguna de las 5 fases anteriores necesita cambios; si una escena nueva "necesita" un cambio en el DSP, es señal de que se está resolviendo mal en la capa de visualización.
- **No sustituir el patrón de reflejo/relleno de `spectralFilter`** ni ningún otro detalle ya validado contra scipy — está fuera de alcance revisitarlo.
- **No usar diagnóstico automático ni IA** para la Escena 5 (heredado del plan anterior: mostrar los números, no interpretarlos por el usuario).
- **No escribir teoría (`docs/teoria.md`, `docs/investigacion.md`)** ni invitar al equipo a GitHub — son decisiones/trabajo del usuario y del equipo, no de este plan técnico.
- **No hacer push a GitHub sin que el usuario lo pida explícitamente**, igual que en la sesión anterior — commitear por fase localmente y esperar confirmación.

## Plan

### Phase 1: Cerrar los cosméticos pendientes de la Fase 4

**Goal:** Dejar la Fase 4 completamente pulida antes de sumar escenas nuevas, para no acumular deuda visual.

**Why this approach:** Son 3 issues ya diagnosticados (no hay que investigarlos, solo corregirlos) y de bajo riesgo — mejor resolverlos primero que dejarlos mezclados con el trabajo nuevo de las Escenas 1 y 5.

- En el CSS del panel (`web/src/style.css`), corregir el recorte de la etiqueta "Línea base" que queda al borde — probablemente un `padding`/`overflow` insuficiente en el contenedor de leyenda de `spectrumScene.js`.
- En `filtersScene.js` (o donde se dibuje la señal superpuesta a las etiquetas de banda), revisar el orden de renderizado/`z-index` en Three.js para que la línea de la señal no tape las etiquetas de banda.
- Investigar el caso "pico dominante 0.79 Hz con bw al máximo y pasa altas": es un residuo de deriva justo en el borde de la transición 0.5-0.8 Hz del `highpass`. Decidir si ensanchar la transición del highpass (ver `filters.js`, `highpass(fc=0.5, transition=0.3)`) rompe algún criterio de la Fase 2/5 antes de tocarlo — si sí, documentar el caso en vez de "arreglarlo" cambiando un filtro ya validado contra scipy.
- Correr `npm test` después de cualquier cambio en `filters.js` para confirmar que las 48 pruebas y la validación de Fase 5 (`validate_dsp.py`) siguen en verde.

**Files:** `web/src/style.css`, `web/src/scenes/filtersScene.js` o `spectrumScene.js` (el que tenga las etiquetas de banda), posiblemente `web/src/dsp/filters.js` (solo si se decide ensanchar el highpass, con extrema cautela).
**Validates with:** inspección visual en el navegador (registro 100, controles al máximo) sin superposición ni recorte; si se tocó `filters.js`, `npm test` (48/48) y `node web/scripts/export_results.mjs && .venv/Scripts/python data/validate_dsp.py` (30/30) siguen en verde.
**Rollback:** `git restore` de los archivos tocados; ninguno de los 3 cosméticos bloquea nada si se decide posponerlos.

### Phase 2: Escena 5 · Diagnóstico (F3-6)

**Goal:** Cerrar la narrativa de la app mostrando FC, HRV y la comparación 100 vs 208 con los números ya validados.

**Why this approach:** Todo el cálculo ya existe y está probado contra scipy (Fase 5 del plan anterior); esta escena es pura presentación de datos ya confiables, siguiendo el mismo patrón que `spectrumScene.js`/`filtersScene.js` de la Fase 4.

- Crear `web/src/scenes/diagnosisScene.js` siguiendo el patrón de escena establecido en la Fase 4 (leer `spectrumScene.js` o `filtersScene.js` primero como plantilla).
- Reutilizar `detectRPeaks`, `matchBeats`, `heartRate`, `heartRateFromSpectrum` de `heart.js` y `nnFromAnnotations`, `nnFromPeaks`, `hrv` de `hrv.js` — llamarlos sobre el registro activo, no reimplementar.
- Mostrar, por registro (100 y 208): FC por picos y por espectro, sensibilidad/PPV del detector contra las anotaciones, SDNN, RMSSD, LF, HF y LF/HF — con los números de referencia documentados en el handoff (100: sens/PPV 100%, FC 74.2 lpm, LF/HF 0.036; 208: sens 96.1%, FC 105.9/132.8 lpm, LF/HF 3.57 con anotaciones).
- Incluir el hallazgo de la divergencia LF/HF anotaciones-vs-detector en el 208 (3.57 vs 0.81) como parte del texto explicativo de la escena — es evidencia real y honesta del proyecto, no ocultarla.
- Decidir si el cálculo de HRV/detector se corre una vez al cargar el registro (cacheado) o en cada frame — dado que `buildSignal` ya cachea con un `Map` en `pipeline.js`, seguir ese mismo patrón para no recalcular FFTs grandes por frame.
- Conectar la escena a `sceneManager.js` como la 4ª escena navegable (leer primero cómo se registraron las escenas 2-4 para no romper el patrón).

**Files:** crear `web/src/scenes/diagnosisScene.js`; modificar `web/src/main.js` (registrar la escena) y `web/index.html`/`style.css` si necesita controles o layout nuevo.
**Validates with:** `npm test` sigue en 48/48 (no se tocó DSP); en el navegador, cambiar entre registro 100 y 208 debe actualizar los números sin recalcular visiblemente mal (sin NaN, sin errores de consola); los números mostrados deben coincidir con los de `data/results/validation_table.md` y el handoff.
**Rollback:** borrar `diagnosisScene.js` y revertir el registro en `sceneManager`/`main.js`; las escenas 1-4 no dependen de esta.

### Phase 3: Escena 1 · Corazón/torso 3D con pulso (F3-2)

**Goal:** Dar una introducción visual y anatómica antes de entrar a la señal y el espectro (actualmente la app arranca directo en la Escena 2, señal con ruido).

**Why this approach:** Es la única escena puramente visual (sin datos DSP nuevos) del roadmap; puede construirse en paralelo con la Escena 5 porque no comparte archivos ni depende de `heart.js`/`hrv.js`, solo de los picos R ya detectados para sincronizar el pulso.

- Crear `web/src/scenes/heartScene.js`: modelo simple de corazón o torso en Three.js (no hace falta un modelo importado complejo — geometrías primitivas combinadas son suficientes para el nivel del curso) con 3-4 electrodos marcados.
- Sincronizar un pulso visual (escala o emisión de luz) con los picos R detectados por `detectRPeaks` sobre el registro activo — reutilizar el resultado ya calculado si la Escena 5 lo cachea, para no correr el detector dos veces por registro.
- Registrar como la **primera** escena en `sceneManager.js` (antes de la actual Escena 2), y ajustar la numeración/textos de "1/N" a "2/N" etc. en las demás escenas si el contador es fijo — revisar cómo `sceneManager.js` calcula el contador antes de asumir que es automático.

**Files:** crear `web/src/scenes/heartScene.js`; modificar `web/src/main.js` (orden de registro de escenas).
**Validates with:** en el navegador, la nueva escena es la primera (1/N), el pulso visual coincide en tiempo con los picos R del registro (verificar a ojo contra el trazado de la Escena 2, que ya muestra las mismas anotaciones), sin errores de consola.
**Rollback:** borrar `heartScene.js` y quitar su registro en `main.js`; las demás escenas vuelven a su numeración anterior.

### Phase 4: Serie de Fourier animada (F3-7)

**Goal:** Introducción conceptual, independiente del ECG: círculos girando (epiciclos) que dibujan una forma de onda al sumar armónicos, para explicar de dónde sale la idea de Fourier antes de aplicarla al corazón.

**Why this approach:** Es la única escena conceptual y no depende de ningún dato de PhysioNet ni de `pipeline.js`; puede construirse en paralelo con las Fases 2 y 3 sin ningún riesgo de solape de archivos.

- Crear `web/src/scenes/fourierSeriesScene.js`: coeficientes de una serie de Fourier simple (por ejemplo, aproximar una onda cuadrada o un latido estilizado) dibujados como círculos anidados (epiciclos) cuya suma de posiciones traza la curva.
- Control deslizante para el número de términos de la serie (empezar en 1, permitir subir a 10-20) — al cambiarlo, el dibujo debe verse más fiel a la forma objetivo.
- Puede reusar `fft.js`/`ifft` si se decide partir de una forma real y obtener sus coeficientes por FFT, o coeficientes analíticos cerrados si se elige una onda cuadrada/triangular — decisión de implementación, no bloqueante para el resto del plan.
- Colocar esta escena al principio de la navegación (antes o después de la Escena 1, es una decisión de guion narrativo del equipo, no técnica) o dejarla también accesible desde la Escena 1.

**Files:** crear `web/src/scenes/fourierSeriesScene.js`; modificar `web/src/main.js` (registro y orden).
**Validates with:** en el navegador, mover el deslizador de términos cambia visiblemente el dibujo (más términos → forma más fiel), sin errores de consola.
**Rollback:** borrar el archivo y su registro; no depende de ninguna otra escena ni el DSP del ECG depende de ella.

### Phase 5: Publicar la app (F4-4)

**Goal:** Tener una URL pública (o al menos accesible sin `npm run dev`) para practicar la exposición y como respaldo si falla la laptop de la presentación.

**Why this approach:** La app es completamente estática después de `npm run build` (Vite + datos JSON ya committeados en `web/public/data/`), así que GitHub Pages o Netlify son suficientes sin backend.

- Confirmar que `npm run build` desde `web/` genera un `dist/` que funciona sirviéndolo estático (probar con algo simple, por ejemplo `npx serve dist` o similar, antes de configurar el hosting).
- Configurar GitHub Pages (más simple, ya hay repo en GitHub) o Netlify (más simple para preview de PRs, si el equipo va a colaborar) — **el usuario debe decidir cuál**, no asumir.
- Ajustar `base` en `vite.config` si hace falta (GitHub Pages con repo no raíz normalmente necesita `base: '/UD.AnalisisFourier.ECG/'`).
- Documentar la URL pública en `README.md`.
- Recordar en el README o en un comentario visible que F3-8 (medir 60 fps reales) sigue pendiente y debe hacerse en la laptop física de la exposición, no en este despliegue.

**Files:** `web/vite.config.js` (o crearlo si no existe — confirmar primero), posible workflow de GitHub Actions si se automatiza el deploy, `README.md`.
**Validates with:** la URL pública carga la app completa (las 5-6 escenas), sin errores de consola, con los datos de PhysioNet cargando correctamente (revisar rutas relativas tras el cambio de `base`).
**Rollback:** el despliegue es aparte del código de la app; revertir solo implica deshacer la config de `base`/el workflow, no afecta `npm run dev` local.

## Dependencies & Order

- La Fase 1 (cosméticos) no depende de nada y debería ir primero por ser rápida y de bajo riesgo, pero no bloquea a las demás si se decide posponerla.
- Las Fases 2, 3 y 4 (Escena 5, Escena 1, animación de Fourier) **no comparten archivos entre sí** y pueden ir en paralelo — es el mismo patrón de paralelización sin solape que funcionó en las 5 fases anteriores (ver handoff, "What We Tried" punto 3).
- La Fase 5 (deploy) necesita que las escenas que se quieran mostrar en la demo pública ya estén integradas — al menos esperar a que la Fase 1 esté lista; las Fases 2-4 pueden ir después del primer deploy y redeployarse.
- Si se recupera la infraestructura multi-agente de la sesión anterior (sesiones pares `planner`/`reviewer`/`builder_1`/`builder_2`, ver Open Questions del handoff), las Fases 2, 3 y 4 de este plan son el candidato natural para repartir entre `builder_1` y `builder_2` en paralelo, con `planner` coordinando igual que antes.

## Risks & Mitigations

- **`sceneManager.js` no se leyó a fondo en la sesión anterior** (probabilidad alta de sorpresas en su API). Mitigación: es la primera lectura obligatoria antes de tocar cualquier escena nueva; no asumir la forma de `createSceneManager({...})`.
- **Reordenar escenas rompe la numeración "1/N"** si el contador no es dinámico. Mitigación: revisar cómo se calcula antes de insertar la Escena 1 al principio; si es un array fijo, el fix es trivial (insertar en el array), si está hardcodeado en el HTML puede necesitar más cambios.
- **La Escena 5 recalculando HRV/detector en cada frame** degradaría el rendimiento (HRV hace una FFT completa). Mitigación: cachear igual que `buildSignal` en `pipeline.js` (`Map` por registro), calcular una sola vez al cambiar de registro.
- **Tocar `highpass` en la Fase 1 para arreglar el residuo de 0.79 Hz** podría romper la validación de Fase 5 contra scipy (±3 dB en SNR después). Mitigación: correr `validate_dsp.py` inmediatamente después de cualquier cambio en `filters.js`; si falla, revertir y documentar el caso en vez de forzar el arreglo.
- **F3-8 (fps reales) sigue sin poder medirse en un entorno automatizado** (confirmado en la sesión anterior: `requestAnimationFrame` se limita a ~1fps en el navegador de automatización). Mitigación: no es bloqueante para ninguna fase de este plan; queda como tarea manual en la laptop de exposición, no como criterio de validación de ninguna fase aquí.

## Success Criteria

- **Mínimo viable:** Fase 1 (cosméticos) resuelta y Fase 2 (Escena 5) completa y navegable, mostrando los números de FC/HRV ya validados sin errores de consola.
- **Éxito completo:** las 5 fases de este plan completas — Escenas 1 y 5 integradas en `sceneManager.js`, animación de Fourier funcionando con el deslizador de términos, app desplegada en una URL pública, y `npm test` sigue en 48/48 (sin regresiones en el DSP).
- En cualquier punto: `git diff --stat -- web/src/dsp/` debe seguir vacío salvo que la Fase 1 decida tocar `highpass` deliberadamente (y en ese caso, la validación de scipy debe seguir en 30/30).

## Quick Start

```bash
# Restaurar contexto completo
cat plans/handoffs/HANDOFF_standalone-040a42b2_multiagent-fases-1-5_2026-09-16.md

# Archivos clave antes de tocar cualquier escena
cat web/src/scenes/sceneManager.js      # API de registro de escenas — leer primero, no asumir
cat web/src/scenes/spectrumScene.js     # patrón de escena más reciente y simple a imitar
cat web/src/scenes/filtersScene.js      # patrón con controles interactivos (checkboxes)
cat web/src/pipeline.js                 # buildSignal/defaultControls — reusar, no reimplementar
cat web/src/dsp/heart.js web/src/dsp/hrv.js   # funciones que la Escena 5 debe llamar

# Datos de referencia (números que la Escena 5 debe mostrar)
cat data/results/validation_table.md
cat data/results/js_results.json

# Verificar estado inicial (debe dar 48 pass, árbol limpio)
cd web && npm test
git status -s

# Primera acción concreta
# Fase 1: abrir web/src/style.css y web/src/scenes/spectrumScene.js, localizar la
# etiqueta "Línea base" recortada en la leyenda de bandas y corregir el padding/overflow.
```
