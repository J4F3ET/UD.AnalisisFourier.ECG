# Hoja de ruta · Del latido al espectro

Estado: `[ ]` pendiente · `[~]` en curso · `[x]` hecho
Responsables: asignar en la columna **Quién** con las iniciales de cada integrante.

Roles:
- **TEO** · Teoría e investigación
- **DSP** · Datos y matemáticas (Python, FFT, filtros, HRV)
- **VIS** · Visualización (Three.js, diseño)
- **INT** · Integración y exposición

Fechas: pendientes hasta conocer la fecha de entrega.

---

## Fase 0 · Base del proyecto ✅

| ID | Tarea | Rol | Quién | Estado |
|---|---|---|---|---|
| F0-1 | Crear repositorio y estructura (`data/`, `web/`, `docs/`) | INT | | [x] |
| F0-2 | Script que exporta los registros 100 y 208 y el ruido `bw`, `ma` y `em` de PhysioNet | DSP | | [x] |
| F0-3 | FFT e FFT inversa propias en JS | DSP | | [x] |
| F0-4 | Pruebas de la FFT contra NumPy (7 pruebas pasan) | DSP | | [x] |
| F0-5 | Escena base: señal en el tiempo, espectro en 3D e interferencia de 60 Hz | VIS | | [x] |
| F0-6 | Subir el repositorio a GitHub (privado) e invitar al equipo | INT | | [~] |

## Fase 1 · Teoría e investigación

| ID | Tarea | Rol | Quién | Estado | Hecho cuando… |
|---|---|---|---|---|---|
| F1-1 | Serie de Fourier: definición, coeficientes y ejemplo de onda cuadrada | TEO | | [x] | Sección en `docs/teoria.md` con fórmulas |
| F1-2 | Transformada continua y discreta | TEO | | [x] | Sección con fórmulas y su interpretación |
| F1-3 | FFT: por qué es O(N log N) y cómo funciona la inversión de bits | TEO + DSP | | [ ] | Explicación ligada a `fft.js` |
| F1-4 | Muestreo, Nyquist, resolución en frecuencia y aliasing | TEO | | [ ] | Ejemplo con fs = 360 Hz |
| F1-5 | Ventanas y fuga espectral | TEO | | [ ] | Comparación entre ventana rectangular y Hann |
| F1-6 | Fisiología básica del ECG: onda P, complejo QRS, onda T y derivaciones | TEO | | [ ] | Sección en `docs/investigacion.md` |
| F1-7 | Otras aplicaciones de Fourier en medicina: resonancia magnética, bioimpedancia, EEG y Doppler | TEO | | [ ] | Una ficha por aplicación con fuente |
| F1-8 | Bibliografía en formato APA o IEEE (confirmar con el profesor) | TEO | | [ ] | Lista en `docs/referencias.md` |

## Fase 2 · Procesamiento de la señal (sin gráficos 3D)

| ID | Tarea | Rol | Quién | Estado | Hecho cuando… |
|---|---|---|---|---|---|
| F2-1 | Mezclar el ECG con ruido real (`bw`, `ma`, `em`) y con 60 Hz, con la intensidad ajustable | DSP | | [x] | Función en `web/src/dsp/noise.js` con pruebas |
| F2-2 | Ventana de Hann | DSP | | [x] | Prueba que muestra menos fuga espectral |
| F2-3 | Filtro que elimina solo los 60 Hz, aplicado sobre el espectro | DSP | | [x] | El pico de 60 Hz baja más de 95 % |
| F2-4 | Filtro que quita las frecuencias bajas (< 0.5 Hz) | DSP | | [x] | La línea base queda plana con `bw` |
| F2-5 | Filtro que quita las frecuencias altas (> 40 Hz) | DSP | | [x] | El ruido `ma` se reduce visiblemente |
| F2-6 | Medir la mejora: relación señal/ruido antes y después de filtrar | DSP | | [x] | Número mostrado para cada filtro |
| F2-7 | Detector de latidos (picos R) | DSP | | [x] | Acierta más de 95 % en el registro 100 frente a las anotaciones |
| F2-8 | Frecuencia cardiaca a partir de los latidos y del pico del espectro | DSP | | [x] | Ambos métodos coinciden con un margen de ±3 lpm |
| F2-9 | HRV: intervalos entre latidos, espectro y relación entre las bandas baja y alta | DSP | | [x] | Valores de los registros 100 y 208 |
| F2-10 | Comprobar filtros y HRV en Python con `scipy` | DSP | | [x] | Script `data/validate_dsp.py` |
| F2-11 | (Opcional) Comparar con un filtro IIR clásico | DSP | | [ ] | Tabla comparativa |

## Fase 3 · Visualización (Three.js)

| ID | Tarea | Rol | Quién | Estado | Hecho cuando… |
|---|---|---|---|---|---|
| F3-1 | Sistema de escenas: navegación entre escenas, transiciones y panel de texto | VIS | | [x] | Se puede avanzar y retroceder |
| F3-2 | **Escena 1** · Corazón o torso en 3D con electrodos y pulso que viaja | VIS | | [x] | Modelo sincronizado con los latidos |
| F3-3 | **Escena 2** · Señal con ruido y controles para cada tipo de ruido | VIS | | [x] | Usa F2-1 |
| F3-4 | **Escena 3** · Espectro 3D con las bandas de cada ruido señaladas | VIS | | [x] | Evoluciona la escena base |
| F3-5 | **Escena 4** · Activar los filtros y ver la señal y el espectro cambiar al mismo tiempo | VIS | | [x] | Usa F2-3 a F2-6 |
| F3-6 | **Escena 5** · Diagnóstico: frecuencia cardiaca, HRV y comparación entre 100 y 208 | VIS | | [x] | Usa F2-7 a F2-9 |
| F3-7 | Serie de Fourier animada con círculos (introducción; dibuja una onda cuadrada, no un latido) | VIS | | [x] | Ajustar el número de términos cambia el dibujo |
| F3-8 | Rendimiento estable a 60 fps en la laptop que se usará al exponer | VIS | | [ ] | Medido con el monitor de rendimiento (probar también la calidad baja, tecla B) |
| F3-9 | **Escena 0** · Plano gigante con todo el recorrido: muestreo, cuantización, Fourier, espectro y FC | VIS | | [x] | Deslizadores de fs, bits y armónicos |
| F3-10 | Interludio de armónicos del ECG: coeficientes a₀, aₙ, bₙ y reconstrucción en vivo | VIS + DSP | | [x] | Pruebas en `fourierCoefficients.test.js` |
| F3-12 | Escena de la transformada: latido aislado (no periódico) y ejemplo de clase e^{-5t}u(t) | VIS + DSP | | [x] | Pruebas en `fourierTransform.test.js` y `beat.test.js` |
| F3-13 | Fichas de checkpoints del profesor con fórmulas en LaTeX (serie, armónicos, transformada, filtros) | VIS + TEO | | [x] | Pruebas en `math/formulas.test.js` |
| F3-11 | Etiquetas "?" con glosario de conceptos encadenados de lo básico a lo avanzado | VIS + TEO | | [x] | Pruebas en `concepts.test.js` |

## Fase 4 · Pulido

| ID | Tarea | Rol | Quién | Estado |
|---|---|---|---|---|
| F4-1 | Textos explicativos por escena, revisados por TEO | TEO + VIS | | [ ] |
| F4-2 | Identidad visual: paleta, tipografía e íconos | VIS | | [~] |
| F4-3 | Funciona en proyector: contraste y tamaño de letra | VIS | | [ ] |
| F4-4 | Publicar la app en la intranet (LXC 103 + Tailscale, despliegue sin cortes) | INT | | [x] |

## Fase 5 · Exposición

| ID | Tarea | Rol | Quién | Estado |
|---|---|---|---|---|
| F5-1 | Guion: problema → teoría → aplicaciones → demo → conclusiones | INT | | [ ] |
| F5-2 | Diapositivas | INT + TEO | | [ ] |
| F5-3 | Video de respaldo de la demo | INT | | [ ] |
| F5-4 | Informe escrito, si lo piden | TEO | | [ ] |
| F5-5 | Dos ensayos completos con tiempo medido | Todos | | [ ] |

## Extras (solo si sobra tiempo)

| ID | Tarea | Rol |
|---|---|---|
| X-1 | Espectrograma 3D: cómo cambia el espectro con el tiempo | VIS + DSP |
| X-2 | ECG en vivo con AD8232 y ESP32, usando la laptop con batería | DSP |
| X-3 | Escena de bioimpedancia a varias frecuencias (balanzas inteligentes) | VIS + TEO |

---

## Dependencias

```
F1 (teoría) ───────────────────────────────┐
F2-1 ─► F2-2 ─► F2-3..F2-6 ─► F3-5          ├─► F4 ─► F5
F2-7 ─► F2-8 ─► F2-9 ────────► F3-6          │
F3-1 ─► F3-2, F3-3, F3-4, F3-7 ────────────┘
```

Las fases F1, F2 y F3-1 pueden avanzar al mismo tiempo.

## Próximas tareas sugeridas

1. **Entrega 2–3 dic:** ensayar con `docs/guion-checkpoints.md`. Falta en teoría F1-3 a F1-8 (`docs/teoria.md` tiene llenas las secciones 1, 2 y 6).
2. **F4-1** Revisar los textos de las escenas y del glosario de etiquetas "?" (`web/src/concepts.js`) con TEO.
3. **F3-8** Medir los fps en la laptop de la exposición, con calidad normal y baja.
4. **F4-3** Probar en el proyector: contraste y tamaño de letra.
5. **F4-4** Hecho en la intranet (LXC 103 + Tailscale). Publicar en internet (GitHub Pages exige repo público, o Netlify) queda opcional.
6. **F0-6** Invitar al equipo como colaboradores en GitHub (faltan los usuarios).
7. **F5** Guion, diapositivas, video de respaldo y ensayos.
