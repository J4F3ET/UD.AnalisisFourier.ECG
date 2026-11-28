// Glosario de conceptos, de lo basico a lo avanzado. Cada concepto explica
// con palabras simples y lista los conceptos previos que lo hacen posible
// (`requires`). Las etiquetas flotantes de las escenas 3D abren estas tarjetas.

export const CONCEPTS = {
  senal: {
    title: "Señal",
    simple:
      "Una señal es un número que cambia con el tiempo. Piensa en la temperatura de tu cuarto medida cada minuto: si la dibujas, obtienes una línea que sube y baja.",
    requires: [],
  },
  frecuencia: {
    title: "Frecuencia",
    simple:
      "Es cuántas veces por segundo se repite algo. Si algo se repite 2 veces por segundo, su frecuencia es 2 Hz (hertz). Tu corazón en reposo late cerca de 1.2 veces por segundo, es decir, 1.2 Hz.",
    requires: ["senal"],
  },
  muestreo: {
    title: "Muestreo (digitalizar el tiempo)",
    simple:
      "El corazón produce un voltaje continuo, que existe en cada instante. Un computador no puede guardar infinitos instantes, así que mide ese voltaje cada cierto tiempo fijo, como sacarle fotos a la señal. Cuántas fotos por segundo se toman es la frecuencia de muestreo: aquí, 360 por segundo.",
    requires: ["senal", "frecuencia"],
  },
  cuantizacion: {
    title: "Cuantización (digitalizar la altura)",
    simple:
      "Cada medida es un voltaje con infinitos decimales, y el computador solo guarda un número de dígitos limitado. Por eso se redondea al escalón más cercano. Con más bits hay más escalones y el redondeo es más fino: con 11 bits hay 2048 escalones.",
    requires: ["muestreo"],
  },
  nyquist: {
    title: "Regla de Nyquist",
    simple:
      "Para no perder una frecuencia hay que medir al menos el doble de rápido que ella. Con 360 muestras por segundo se pueden ver frecuencias hasta 180 Hz. Si mides más lento, una onda rápida se disfraza de una lenta que no existe.",
    requires: ["muestreo", "seno"],
  },
  ecg: {
    title: "ECG (electrocardiograma)",
    simple:
      "Es el voltaje diminuto que produce el corazón al latir, medido en la piel. Al dibujarlo en el tiempo se ve una señal con un pico alto en cada latido.",
    requires: ["senal"],
  },
  electrodo: {
    title: "Electrodo",
    simple:
      "Un parche pegado a la piel que mide la diferencia de voltaje entre dos puntos del cuerpo. Dos electrodos bastan para dibujar el ECG.",
    requires: ["ecg"],
  },
  latido: {
    title: "Latido y pico R",
    simple:
      "Cada latido deja en el ECG un pico alto y angosto llamado pico R. Contar los picos R es la forma más simple de saber cuántas veces late el corazón.",
    requires: ["ecg"],
  },
  rr: {
    title: "Intervalo RR",
    simple:
      "Es el tiempo, en segundos, entre un pico R y el siguiente. Si es 0.8 s, el corazón late 75 veces por minuto. Los intervalos no son exactamente iguales: esa variación es la que se estudia.",
    requires: ["latido"],
  },
  fc: {
    title: "Frecuencia cardiaca",
    simple:
      "Latidos por minuto (lpm). Se calcula como 60 dividido entre el intervalo RR típico. También se puede sacar del espectro, buscando la frecuencia más fuerte cerca de 1 Hz.",
    requires: ["latido", "frecuencia"],
  },
  seno: {
    title: "Onda seno",
    simple:
      "La onda más simple que existe: sube y baja suavemente, siempre igual. Solo tiene dos datos: cada cuánto se repite (frecuencia) y qué tan alta es (amplitud). Es lo que dibuja la punta de algo que gira en círculo.",
    requires: ["frecuencia"],
  },
  suma: {
    title: "Sumar ondas",
    simple:
      "Si sumas dos ondas punto por punto obtienes una onda nueva, más complicada. Sumando muchas senoides se pueden armar formas muy distintas a una senoide, hasta con esquinas.",
    requires: ["seno"],
  },
  fourier: {
    title: "Idea de Fourier",
    simple:
      "Fourier descubrió que cualquier señal repetitiva es una suma de ondas seno de distintas frecuencias. Es como una receta: te dice cuánto de cada frecuencia hay que mezclar para obtener tu señal.",
    requires: ["suma", "frecuencia"],
  },
  armonico: {
    title: "Armónico",
    simple:
      "Son las senoides de la receta de Fourier. El armónico 1 se repite una vez en la ventana, el 2 se repite dos veces, el 3 tres veces, y así. Los primeros dan la forma lenta; los últimos, los detalles finos.",
    requires: ["fourier"],
  },
  coef: {
    title: "Coeficientes aₙ y bₙ",
    simple:
      "Cada armónico es una mezcla de un coseno y un seno. aₙ dice cuánto coseno y bₙ cuánto seno lleva el armónico n. Una barra alta significa que ese armónico pesa mucho en la señal; una casi nula, que casi no aporta.",
    requires: ["armonico"],
  },
  a0: {
    title: "a₀/2: el valor medio",
    simple:
      "Es el nivel promedio de la señal, el valor alrededor del cual sube y baja. Es la parte de la receta que no oscila.",
    requires: ["senal"],
  },
  gibbs: {
    title: "Esquinas y muchos términos",
    simple:
      "Un pico angosto, como el QRS, es una esquina casi vertical. Para dibujar esquinas con senoides suaves hacen falta muchísimas, por eso el QRS aparece al final al subir los armónicos.",
    requires: ["armonico"],
  },
  espectro: {
    title: "Espectro",
    simple:
      "Es la receta de Fourier dibujada: cada barra dice cuánta fuerza tiene una frecuencia en la señal. Con la señal vemos qué pasa en el tiempo; con el espectro, qué frecuencias la forman.",
    requires: ["fourier", "frecuencia"],
  },
  fft: {
    title: "FFT",
    simple:
      "Es un método rápido que usa el computador para calcular la receta de Fourier de una señal muestreada. Lo que antes tomaba millones de cuentas ahora toma milésimas de segundo.",
    requires: ["espectro"],
  },
  ruido: {
    title: "Ruido",
    simple:
      "Todo lo que se mezcla con la señal y no es el corazón: el movimiento del pecho al respirar, los músculos, la corriente de la pared. Es ruido porque tapa la señal que queremos medir.",
    requires: ["senal"],
  },
  deriva: {
    title: "Deriva de la línea base",
    simple:
      "Un movimiento muy lento hacia arriba y abajo de toda la señal, causado por la respiración o el movimiento. Como es muy lento, en el espectro vive pegada al 0 Hz.",
    requires: ["ruido", "frecuencia"],
  },
  musculo: {
    title: "Ruido muscular",
    simple:
      "Cuando te mueves, tus músculos también producen voltaje. Es un temblor muy rápido, por eso en el espectro ocupa las frecuencias altas, sobre 40 Hz.",
    requires: ["ruido", "frecuencia"],
  },
  red60: {
    title: "Interferencia de red (60 Hz)",
    simple:
      "La corriente de los enchufes oscila 60 veces por segundo y se cuela en el cable. Es una senoide perfecta de 60 Hz, así que en el espectro es una línea angosta justo en 60.",
    requires: ["ruido", "seno"],
  },
  filtro: {
    title: "Filtro",
    simple:
      "Un filtro baja o apaga ciertas frecuencias del espectro y deja pasar las demás. Para quitar los 60 Hz, se apaga esa barra del espectro y se reconstruye la señal.",
    requires: ["espectro", "ruido"],
  },
  snr: {
    title: "SNR (señal a ruido)",
    simple:
      "Un número, en decibelios (dB), que dice cuánto más fuerte es la señal que el ruido. Más dB significa señal más limpia: 30 dB es muy limpia, 0 dB es que señal y ruido pesan igual.",
    requires: ["ruido", "senal"],
  },
  hrv: {
    title: "Variabilidad cardiaca (HRV)",
    simple:
      "Un corazón sano no late como metrónomo: los intervalos RR cambian un poco de latido a latido. Medir cuánto cambian dice cosas del sistema nervioso que controla el corazón.",
    requires: ["rr"],
  },
  lfhf: {
    title: "LF y HF",
    simple:
      "Si tratas la lista de intervalos RR como una señal, también tiene espectro. LF es la fuerza de sus variaciones lentas (0.04–0.15 Hz) y HF de las rápidas (0.15–0.4 Hz). Su cociente LF/HF se usa para comparar el balance del sistema nervioso.",
    requires: ["hrv", "espectro"],
  },
  "senal-no-periodica": {
    title: "Señal no periódica",
    simple:
      "Es una señal que ocurre una sola vez, como un latido aislado, y no se repite. La serie de Fourier necesita un periodo que se repite, así que para estas señales usamos la transformada.",
    requires: ["fourier", "senal"],
  },
  transformada: {
    title: "Transformada de Fourier: F(ω)",
    simple:
      "Es la receta de Fourier para una señal que no se repite. F(ω) dice cuánto pesa cada frecuencia ω en la señal, y se dibuja como un espectro. Su módulo |F(ω)| es la altura de cada barra.",
    requires: ["senal-no-periodica", "espectro"],
  },
  "transformada-inversa": {
    title: "Cómo vuelve la señal",
    simple:
      "La transformada inversa hace el camino de vuelta: suma las frecuencias de F(ω) y reconstruye la señal en el tiempo. Si solo usamos las frecuencias hasta un límite, la señal sale más suave.",
    requires: ["transformada"],
  },
};

export function leadsTo(id) {
  return Object.keys(CONCEPTS).filter((key) => CONCEPTS[key].requires.includes(id));
}

// Camino de aprendizaje: todos los requisitos de `id`, de lo mas basico a `id`.
export function learningPath(id) {
  const seen = new Set();
  const order = [];
  (function visit(key) {
    if (seen.has(key)) return;
    seen.add(key);
    for (const req of CONCEPTS[key].requires) visit(req);
    order.push(key);
  })(id);
  return order;
}
