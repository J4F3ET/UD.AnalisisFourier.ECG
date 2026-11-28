# Del latido al espectro

Análisis de Fourier aplicado al electrocardiograma (ECG). Aplicación web interactiva en 3D que muestra cómo la transformada de Fourier permite limpiar, analizar e interpretar la señal eléctrica del corazón con datos médicos reales de PhysioNet.

- Hoja de ruta y tareas: [ROADMAP.md](ROADMAP.md)
- Teoría: [docs/teoria.md](docs/teoria.md)
- Video del proyecto (speech): [docs/speech-video.md](docs/speech-video.md) · Guion de checkpoints: [docs/guion-checkpoints.md](docs/guion-checkpoints.md)
- Informe teoría del curso vs app: [docs/Informe_teoria_curso_vs_app.pdf](docs/Informe_teoria_curso_vs_app.pdf)
- Investigación de aplicaciones: [docs/investigacion.md](docs/investigacion.md)
- Referencias: [docs/referencias.md](docs/referencias.md)

## Arranque rápido

Requiere **Node.js 20.19 o superior** (o 22.12+). Compruébalo con `node -v`: con Node 20.0–20.18 Vite no arranca.

```bash
cd web
npm install
npm run dev
```

Abre http://localhost:5173. No hace falta Python ni descargar nada: los datos y el modelo 3D ya están en el repositorio.

`npm install` solo se necesita la primera vez (o cuando cambie `package.json`). Para detener la app, `Ctrl + C` en la terminal.

## Cómo se usa

La app tiene 9 escenas. Se avanza con los botones **Anterior / Siguiente** del panel o con las flechas **← →** del teclado.

| # | Escena | Qué muestra |
|---|---|---|
| 1 | Escena 0 · El camino completo | Plano gigante con todo el recorrido: corazón → muestreo → cuantización → Fourier → espectro → frecuencia cardiaca. Botones para volar a cada estación y deslizadores de muestras por segundo, bits y armónicos. |
| 2 | Escena 1 · El corazón | Modelo anatómico que late con los latidos reales, torso, electrodos y cables. |
| 3 | Interludio · Series de Fourier | Círculos que giran y suman ondas hasta formar una onda cuadrada. |
| 4 | Interludio · Los armónicos del ECG | Coeficientes a₀, aₙ y bₙ de una ventana real del ECG y su reconstrucción en vivo. |
| 5 | La transformada: una señal no periódica | Un latido aislado (no se repite) y su transformada F(ω), con la señal reconstruida hasta ω_max. Modo «ejemplo de clase» con e^{-5t}u(t) → 1/(5+iω) y tabla clase vs app. |
| 6 | Escena 2 · La señal con ruido | Deslizadores para sumar ruido real (respiración, músculo, electrodos) y 60 Hz. |
| 7 | Escena 3 · El espectro | Dónde vive cada ruido en el espectro. |
| 8 | Escena 4 · Los filtros | Filtros que apagan zonas del espectro y la mejora medida en SNR. |
| 9 | Escena 5 · El diagnóstico | Frecuencia cardiaca, HRV y comparación entre los registros 100 y 208. |

- **Registro:** el selector del panel cambia entre el registro 100 (ritmo normal) y el 208 (arritmia).
- **Cámara:** arrastra con el ratón para girar y usa la rueda para acercar.
- **Etiquetas "?":** los círculos amarillos dentro de la escena abren una explicación simple del concepto, con enlaces a lo que hay que entender antes. `Esc` o clic en el vacío las cierra.
- **Fichas de checkpoints:** las escenas de serie, transformada y filtros muestran en el panel la ficha que pidió el profesor (Señal · Qué función es · Para qué sirve · Qué le hacemos · Cómo sale la señal), con las fórmulas escritas en LaTeX (KaTeX, funciona sin internet). Guion para exponerla: [docs/guion-checkpoints.md](docs/guion-checkpoints.md).
- **Celular:** el panel es una hoja inferior plegable ("Ver detalles").
- **Calidad baja:** si la computadora va lenta, pulsa **B** o abre http://localhost:5173/?calidad=baja. Apaga el resplandor y baja la resolución.

## Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| `npm run dev` falla con un error de versión o de sintaxis | Node demasiado viejo. Instala Node 22 LTS. |
| La app abre en 5174 u otro puerto | Ya había otra copia usando el 5173 y Vite eligió el siguiente libre. Usa la dirección que muestra la terminal, o cierra la otra copia. |
| La página carga pero dice "No se encontró data/…json" | Faltan los datos. Comprueba que existe `web/public/data/` (viene en el repositorio) o regenera los datos (ver abajo). |
| El corazón se ve como formas simples | No cargó `web/public/models/heart.glb`. La app sigue funcionando con un corazón de respaldo; revisa que el archivo exista (3.8 MB). |
| Va lenta o entrecortada | Usa la calidad baja (tecla **B**). |
| En la consola aparecen avisos `X4122 … double precision` | Son avisos del compilador de gráficos en algunas tarjetas (Windows). Son inofensivos. |

## Compilar la versión final

```bash
cd web
npm run build
npm run preview
```

El build está configurado para GitHub Pages, con la base `/UD.AnalisisFourier.ECG/`. Por eso `npm run preview` la sirve en http://localhost:4173/UD.AnalisisFourier.ECG/ y **no** en la raíz: en http://localhost:4173/ se ve una página vacía.

Para servir `web/dist/` desde otra ruta (por ejemplo la raíz de un servidor o una memoria USB), compila con rutas relativas:

```bash
npx vite build --base ./
```

### Despliegue en la intranet (LXC 103)

La app corre en un contenedor del Proxmox de casa (`192.168.1.20`, y por Tailscale en `100.121.142.40` / `fourier-ecg.tail5afc32.ts.net`). Se despliega sin cortes con dos puertos:

- **80**: versión pública. **8080**: la otra versión (la nueva antes de publicarla, o la anterior para volver atrás).

```bash
bash deploy/deploy-lxc.sh             # compila, sube a :8080, verifica y publica en :80
bash deploy/deploy-lxc.sh --stage     # solo sube a :8080 para revisarla
bash deploy/deploy-lxc.sh --promote   # publica lo que está en :8080
bash deploy/deploy-lxc.sh --rollback  # vuelve a la versión anterior
```

El cambio es un intercambio atómico de enlaces y una recarga suave de nginx: las visitas en curso no se cortan.

### Publicación

El workflow `.github/workflows/deploy.yml` despliega en GitHub Pages en cada push a `main`. **Hoy no publica nada**: el repositorio es privado y el plan gratuito de GitHub no permite Pages en repositorios privados, así que el paso de despliegue falla. Para la exposición, usa la versión local (`npm run dev` o `npm run preview`).

> La medición de 60 fps reales (F3-8) sigue pendiente y debe hacerse en la laptop de la exposición.

## Pruebas

```bash
cd web
npm test
```

Son 77 pruebas (`node --test`, sin dependencias extra):

- FFT propia contra `numpy.fft.fft`.
- Ventana de Hann, mezcla de ruido, filtros espectrales y SNR (con datos sintéticos y reales).
- Detector de latidos, frecuencia cardiaca y HRV.
- Pipeline de la app, coeficientes de la serie de Fourier y el glosario de conceptos (sin requisitos rotos ni ciclos).
- Transformada continua aproximada (reproduce los valores de clase de e^{-5t}u(t) y del pulso), latido aislado y fórmulas LaTeX.

## Validación cruzada con scipy (opcional)

Compara los resultados de la app con una implementación independiente en Python. Requiere el entorno de Python de la sección siguiente.

```bash
node web/scripts/export_results.mjs
python data/validate_dsp.py
```

Genera `data/results/js_results.json`, `py_results.json` y `validation_table.md` (30 comparaciones, todas dentro de tolerancia).

## Regenerar los datos (opcional)

Los JSON ya están en el repositorio. Solo hace falta repetir esto para cambiar registros o duración. Requiere Python 3.10 o superior.

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

pip install -r data/requirements.txt
python data/export_records.py --seconds 300
python data/generate_fft_fixtures.py
```

## Estructura

```
data/                       Python: datos y validación
  export_records.py         Exporta registros de PhysioNet a web/public/data/
  generate_fft_fixtures.py  Resultados de NumPy para probar la FFT
  validate_dsp.py           Validación cruzada con scipy
  results/                  Tablas y JSON de la validación
web/                        Aplicación (Vite + Three.js)
  public/data/              Registros ECG y ruido (JSON)
  public/models/heart.glb   Modelo 3D del corazón
  scripts/                  export_results.mjs (métricas para la validación)
  src/dsp/                  Matemáticas: FFT, ventanas, ruido, filtros, latidos, HRV
  src/pipeline.js           Mezcla de ruido + filtros + SNR para las escenas
  src/analysis.js           Detector, FC y HRV por registro (con caché)
  src/fourierCoefficients.js  Coeficientes a₀, aₙ, bₙ y reconstrucción
  src/concepts.js           Glosario de las etiquetas "?"
  src/scenes/               Escenas 3D, gestor de escenas y kit visual
docs/                       Teoría, investigación y referencias
plans/                      Planes y traspasos entre sesiones de trabajo
```

## Datos

| Archivo | Origen | Contenido |
|---|---|---|
| `100.json` | MIT-BIH Arrhythmia (mitdb) | Ritmo sinusal normal |
| `208.json` | MIT-BIH Arrhythmia (mitdb) | Extrasístoles ventriculares frecuentes |
| `noise_bw.json` | MIT-BIH Noise Stress Test (nstdb) | Deriva de línea base por la respiración |
| `noise_ma.json` | nstdb | Artefacto muscular |
| `noise_em.json` | nstdb | Movimiento de electrodos |

Todos a 360 Hz, 300 s, primer canal. Los ECG incluyen los latidos anotados por especialistas. La interferencia de la red eléctrica (60 Hz) se genera por código.

Referencias: Goldberger et al., *PhysioBank, PhysioToolkit, and PhysioNet*, Circulation 101(23), 2000. Moody & Mark, *The impact of the MIT-BIH Arrhythmia Database*, IEEE EMB 20(3), 2001.

## Modelo 3D del corazón

El corazón de las escenas 0 y 1 usa el modelo "Human Heart 3D Model" de NIH 3D (entrada [3DPX-022787](https://3d.nih.gov/entries/3DPX-022787)), de Sourav Pan / Biology Notes Online, dominio público (CC0 1.0). Se distribuye como `web/public/models/heart.glb` (3.8 MB, unos 150 mil triángulos). La licencia no exige crédito, pero se cita.

Según los metadatos del archivo, la malla fue generada con Tripo y exportada con Blender. Es una representación ilustrativa de un corazón humano, no una reconstrucción a partir de imágenes médicas. Si el archivo no carga, las escenas usan un corazón hecho con formas simples.

> Proyecto académico. No es un dispositivo médico.
