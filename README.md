# Del latido al espectro

Análisis de Fourier aplicado al electrocardiograma (ECG). Aplicación web interactiva en 3D que muestra cómo la transformada de Fourier permite limpiar, analizar e interpretar la señal eléctrica del corazón con datos médicos reales de PhysioNet.

- Hoja de ruta y tareas: [ROADMAP.md](ROADMAP.md)
- Teoría: [docs/teoria.md](docs/teoria.md)
- Investigación de aplicaciones: [docs/investigacion.md](docs/investigacion.md)

## Estructura

```
data/                     Python: descarga y preparación de datos
  export_records.py       Exporta registros de PhysioNet a web/public/data/
  generate_fft_fixtures.py  Genera resultados de NumPy para probar la FFT
web/                      Aplicación (Vite + Three.js)
  public/data/            Registros ECG y ruido exportados (JSON)
  src/dsp/                Matemáticas: FFT propia y sus pruebas
  src/scenes/             Escenas 3D
docs/                     Teoría, investigación y referencias
```

## Aplicación publicada

https://j4f3et.github.io/UD.AnalisisFourier.ECG/ (se despliega solo con cada push a `main`, vía GitHub Actions).

> La medición de 60 fps reales (F3-8) sigue pendiente y debe hacerse en la laptop de la exposición, no en este despliegue.

## Ejecutar la aplicación

Requiere Node.js 20 o superior.

```bash
cd web
npm install
npm run dev
```

Abrir http://localhost:5173.

## Pruebas

```bash
cd web
npm test
```

Comprueban que nuestra FFT da el mismo resultado que `numpy.fft.fft`.

## Regenerar los datos (opcional)

Los JSON ya están en el repositorio. Solo hace falta repetir esto para cambiar registros o duración. Requiere Python 3.10 o superior.

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r data/requirements.txt
python data/export_records.py --seconds 300
python data/generate_fft_fixtures.py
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
