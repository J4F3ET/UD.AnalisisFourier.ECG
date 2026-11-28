# Teoría

Responsable: TEO. Tareas F1-1 a F1-5 en [ROADMAP.md](../ROADMAP.md).

Notación: $\operatorname{sen}$ para el seno, $\omega = 2\pi/T$ la frecuencia angular, $a_0/2$ para el término constante de la serie. Las deducciones siguen los apuntes de clase (fechas entre paréntesis).

## 1. Serie de Fourier

### 1.1 Idea

Una función periódica de periodo $T$ (es decir, $f(t+T)=f(t)$) se puede escribir como suma de senos y cosenos cuyas frecuencias son múltiplos enteros de la fundamental $\omega = 2\pi/T$. Esto sale del conjunto ortogonal $\{1, \cos(nx), \operatorname{sen}(nx)\}$ en $[-\pi,\pi]$ (apunte del 26/09): sus productos internos se anulan para índices distintos, y cada coeficiente es una proyección sobre su propia norma.

### 1.2 Serie trigonométrica

Para una función de periodo $T = 2p$:

$$
f(t) = \frac{a_0}{2} + \sum_{n=1}^{\infty}\left[a_n\cos(n\omega t) + b_n\operatorname{sen}(n\omega t)\right], \qquad \omega = \frac{2\pi}{T}
$$

Los coeficientes son integrales sobre un periodo. En el intervalo $(-p, p)$:

$$
a_0 = \frac{1}{p}\int_{-p}^{p} f(t)\,dt, \qquad
a_n = \frac{1}{p}\int_{-p}^{p} f(t)\cos\!\left(\frac{n\pi}{p}t\right)dt, \qquad
b_n = \frac{1}{p}\int_{-p}^{p} f(t)\operatorname{sen}\!\left(\frac{n\pi}{p}t\right)dt
$$

Equivalente sobre $(0, T)$, con $1/p = 2/T$:

$$
a_n = \frac{2}{T}\int_0^T f(t)\cos(n\omega t)\,dt, \qquad b_n = \frac{2}{T}\int_0^T f(t)\operatorname{sen}(n\omega t)\,dt
$$

Para $p=\pi$ se recupera el caso $\cos(nt)$, $\operatorname{sen}(nt)$, con $\|1\|^2 = 2\pi$ y $\|\cos(nt)\|^2 = \|\operatorname{sen}(nt)\|^2 = \pi$ (apunte del 26/09). Por eso $a_0$ aparece dividido entre 2 en la serie: el término constante es el promedio de $f$.

### 1.3 Serie compleja y espectro

Con los exponenciales complejos, la misma serie queda:

$$
f(t) = \sum_{n=-\infty}^{\infty} c_n\, e^{in\omega t}, \qquad
c_n = \frac{1}{T}\int_{-T/2}^{T/2} f(t)\, e^{-in\omega t}\,dt
$$

Relación con los coeficientes reales (usando $e^{i\theta} = \cos\theta + i\operatorname{sen}\theta$):

$$
c_0 = \frac{a_0}{2}, \qquad c_n = \frac{a_n - i\,b_n}{2}, \qquad c_{-n} = \overline{c_n}
$$

Por lo tanto $|c_n| = \tfrac{1}{2}\sqrt{a_n^2 + b_n^2}$. El **espectro** es la gráfica de los puntos $(n\omega, |c_n|)$ (apunte del 24/10). Para $f$ real el espectro es simétrico: $|c_{-n}| = |c_n|$. El argumento $\arg(c_n)$ es el espectro de fase.

### 1.4 Ejemplo: onda cuadrada

La función de la escena de series: $f(t) = A$ en $(0,\pi)$, $f(t) = -A$ en $(-\pi,0)$, periodo $2\pi$ (así $\omega = 1$). Es impar, así que $a_n = 0$ y solo quedan los senos:

$$
b_n = \frac{1}{\pi}\int_{-\pi}^{\pi} f(t)\operatorname{sen}(nt)\,dt = \frac{2A}{n\pi}\bigl(1-(-1)^n\bigr) = \frac{4A}{n\pi}\quad (n\ \text{impar}), \qquad b_n = 0 \ (n\ \text{par})
$$

$$
f(t) = \frac{4A}{\pi}\left(\operatorname{sen}t + \frac{\operatorname{sen}3t}{3} + \frac{\operatorname{sen}5t}{5} + \cdots\right)
$$

### 1.5 Versión discreta en la app

La app tiene $N$ muestras de una ventana periódica (potencia de 2). La integral se aproxima por una suma con $\Delta t = T/N$, y el factor $2/T$ pasa a ser $2/N$ (código: `web/src/fourierCoefficients.js`):

$$
a_0 = \frac{2}{N}X[0], \qquad a_n = \frac{2}{N}\operatorname{Re}X[n], \qquad b_n = -\frac{2}{N}\operatorname{Im}X[n]
$$

donde $X[k] = \sum_{k'=0}^{N-1} x[k']\,e^{-2\pi i kk'/N}$ es la FFT de la ventana. La relación $c_n = X[n]/N$ es la misma que arriba. La app no usa el armónico de Nyquist ($n = N/2$).

### 1.6 Fenómeno de Gibbs

Si $f$ tiene un salto, la suma parcial $S_N$ oscila cerca del salto y sobrepasa el valor de $f$ por alrededor de un $9\,\%$ del tamaño del salto. Al sumar más términos, la oscilación se acerca al salto pero el sobrepaso no desaparece: solo se estrecha. En el valor exacto del salto, la serie converge al promedio de los dos lados. Por eso el espectro de una señal con saltos (como el QRS, casi un salto) decae lento, como $1/n$, y hacen falta muchos armónicos para reconstruirla.

## 2. Transformada de Fourier continua y discreta

### 2.1 Definición continua

Para $f:(-\infty,\infty)\to\mathbb{C}$, la transformada de Fourier es (apunte del 07/11):

$$
F(\omega) = \mathcal{F}\{f(t)\} = \int_{-\infty}^{\infty} f(t)\,e^{-i\omega t}\,dt
$$

siempre que la integral exista y sea finita. La inversa, con el factor $1/2\pi$:

$$
f(t) = \frac{1}{2\pi}\int_{-\infty}^{\infty} F(\omega)\,e^{i\omega t}\,d\omega
$$

La transformada es el límite de la serie cuando el periodo $T$ crece sin límite: el espaciado $\omega = 2\pi/T$ se vuelve continuo. Por eso sirve para señales no periódicas, como un latido aislado.

### 2.2 Ejemplo de clase: $f(t) = e^{-5t}u(t)$

$$
\begin{aligned}
F(\omega) &= \int_0^{\infty} e^{-5t}e^{-i\omega t}\,dt = \int_0^{\infty} e^{-(5+i\omega)t}\,dt \\
&= \frac{-1}{5+i\omega}\Bigl[e^{-(5+i\omega)t}\Bigr]_0^{\infty} = \frac{1}{5+i\omega}
\end{aligned}
$$

El límite en $\infty$ es cero porque $|e^{-(5+i\omega)t}| = e^{-5t}\to 0$. Su módulo es $|F(\omega)| = 1/\sqrt{25+\omega^2}$. Valores verificados con la FFT de la app (`web/src/fourierTransform.js`, ver sección 2.4):

| $\omega$ (rad/s) | $\lvert F(\omega)\rvert$ (teoría) | $\lvert F(\omega)\rvert$ (app) |
|---|---|---|
| $0$ | $0.20000$ | $0.20000$ |
| $0.959$ | $0.19642$ | $0.19642$ |
| $4.794$ | $0.14437$ | $0.14436$ |

*Nota:* en $\omega = 4.794$ el valor exacto es $0.144364$ (el apunte redondea a 0.14437).

### 2.3 Ejemplo de clase: pulso $h(t)=1$ si $|t|\le 2$

$$
F(\omega) = \int_{-2}^{2} e^{-i\omega t}\,dt = \left[\frac{e^{-i\omega t}}{-i\omega}\right]_{-2}^{2} = \frac{e^{2i\omega}-e^{-2i\omega}}{i\omega} = \frac{2i\,\operatorname{sen}(2\omega)}{i\omega}
$$

$$
\boxed{F(\omega) = \frac{2\operatorname{sen}(2\omega)}{\omega}}, \qquad F(0) = 4
$$

> **Corrección.** El apunte de clase del 07/11 (sección de complemento) escribe $4\operatorname{sen}(2\omega)/\omega$. El cálculo de arriba da $2\operatorname{sen}(2\omega)/\omega$. La comprobación es $F(0)$: el pulso vale 1 en un intervalo de longitud 4, así que su área, que es $F(0)$, es 4. Con el factor 4 el valor en el origen sería 8, que no coincide con el área. La app usa $2\operatorname{sen}(2\omega)/\omega$ (`analytic.pulse(T)` en `fourierTransform.js`, con $F(0)=2T$).

### 2.4 Versión discreta

Se muestrea $f$ en $t_n = t_0 + n\,\Delta t$ y la integral se aproxima por suma:

$$
F(\omega) \approx \Delta t\sum_{n} f(t_n)\,e^{-i\omega t_n}
$$

Con $M$ puntos (potencia de 2, con relleno de ceros) y $\omega_k = 2\pi k/(M\,\Delta t)$, la exponencial se vuelve $e^{-2\pi i kn/M}$, que es el núcleo de la FFT $X[k]$. Así:

$$
F(\omega_k) \approx \Delta t\; e^{-i\omega_k t_0}\, X[k]
$$

El factor de fase $e^{-i\omega_k t_0}$ corrige el origen de tiempo $t_0$ (código: `transformSamples` en `web/src/fourierTransform.js`, que devuelve la mitad no negativa del espectro, $k = 0,\dots,M/2$). El relleno con ceros hace el espaciado $\omega_k$ más fino, pero no añade información: la forma del espectro es la misma.

Con la serie y la transformada es la misma FFT: en la serie, $c_n = X[n]/N$ (frecuencias $n\omega$ de un periodo); en la transformada, $\Delta t\,X[k]$ (frecuencias $\omega_k$ de una ventana finita).

### 2.5 Aplicación al latido aislado

El latido no es periódico, así que no tiene serie de Fourier, pero sí transformada. La app toma una ventana de $0.25\,\text{s}$ antes y $0.45\,\text{s}$ después de la onda R, resta la línea base (mediana de los bordes) y aplica una rampa coseno de $0.02\,\text{s}$ en cada borde para que la señal empiece y termine en cero. Fuera de la ventana la señal es cero, así que la integral sobre $\mathbb{R}$ se reduce a la integral sobre la ventana (código: `isolateBeat` en `web/src/beat.js`). Después se aplica `transformSamples` a ese corte.

## 3. Transformada rápida de Fourier (FFT)

<!-- F1-3: complejidad O(N log N), inversión de bits. Implementación: web/src/dsp/fft.js -->

## 4. Muestreo y Nyquist

<!-- F1-4: fs = 360 Hz, Nyquist = 180 Hz, resolución = fs / N, aliasing -->

## 5. Ventanas y fuga espectral

<!-- F1-5 -->

## 6. Filtrado en el dominio de la frecuencia

### 6.1 Idea

Filtrar es multiplicar cada componente de frecuencia por una ganancia. Si $X(f)$ es el espectro de la señal con ruido, el espectro filtrado es (apunte del 07/11, notación de la app):

$$
Y(f) = H(f)\,X(f), \qquad y(t) = \mathcal{F}^{-1}\{Y\}
$$

donde $H(f)$ es la ganancia del filtro: $1$ en la zona que se conserva y $0$ en la que se quita. En la app $H$ no es un escalón ideal sino una rampa coseno suave, para evitar oscilaciones en el tiempo (ver Gibbs, sección 1.6). Con la FFT, el filtrado es: FFT de la señal, multiplicar bin a bin por $H$, IFFT. Cada bin es una frecuencia $f_k = k\,f_s/N$ (código: `spectralFilter` en `web/src/dsp/filters.js`).

### 6.2 Los tres filtros de la app

Las ganancias están definidas en `web/src/dsp/filters.js` como funciones de $|f|$, y se combinan multiplicándose:

| Filtro | Zona que se quita | Parámetros | Ganancia $H(f)$ |
|---|---|---|---|
| Notch 60 Hz | Red eléctrica | centro 60 Hz, media banda 0.5 Hz, transición 0.5 Hz | $0$ cerca de 60 Hz, $1$ fuera |
| Pasa altos | Línea base | corte 0.5 Hz, transición 0.3 Hz | $0$ por debajo de 0.5 Hz, $1$ por encima |
| Pasa bajos | Músculo y ruido de alta frecuencia | corte 40 Hz, transición 5 Hz | $1$ por debajo de 40 Hz, $0$ por encima |

Una $H$ escalón sería ideal pero produciría oscilaciones (Gibbs) en el tiempo. La rampa coseno $\tfrac{1}{2}\bigl(1-\cos(\pi x)\bigr)$ en la transición baja ese efecto.

Antes de filtrar, la app resta la media (así el término de continua no se pierde en la FFT) y rellena la señal con reflejo hasta la siguiente potencia de 2. Al final, la ganancia de continua se suma otra vez.

### 6.3 Señal limpia de referencia

Para medir cuánto mejora el filtro, la app construye una referencia: el ECG limpio (sin ruido) pasado por el mismo filtro. Así el SNR mide solo el ruido que queda, no el efecto del filtro sobre la forma del ECG (código: `pipeline.js`).

### 6.4 SNR en decibelios

La relación señal a ruido se mide en dB (apunte de Teoría de la Información, 24/08):

$$
\mathrm{SNR}_{dB} = 10\log_{10}\frac{P_s}{P_r}, \qquad P_s = \sum_n s_n^2, \qquad P_r = \sum_n \bigl(s_n - x_n\bigr)^2
$$

donde $s_n$ es la referencia limpia y $x_n$ la señal a medir (con ruido o filtrada). Si $P_r = 0$ el SNR es infinito. La app muestra el SNR antes y después del filtro, y la mejora es la diferencia en dB (código: `snrDb` en `web/src/dsp/filters.js`).

## 7. Variabilidad del ritmo cardiaco (HRV)

<!-- Banda baja 0.04–0.15 Hz, banda alta 0.15–0.4 Hz -->
