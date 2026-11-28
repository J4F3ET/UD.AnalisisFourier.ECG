# Guion de checkpoints para la exposición

Responsable: TEO. Sirve para presentar la app ante el profesor: para cada checkpoint, dónde mirar en la app y qué decir.

Los títulos de escena son los que muestra la app. La transformada es la escena nueva "La transformada: una señal no periódica", que va después de los armónicos del ECG.

## Tabla de checkpoints

| Checkpoint | Dónde se ve (escena y elemento) | Qué decir |
|---|---|---|
| Señal periódica | "Interludio · Series de Fourier" (onda cuadrada y círculos giratorios). "Interludio · Los armónicos del ECG" (ventana de 2048 muestras, $a_0/2$, $a_n$, $b_n$). | "La onda cuadrada se repite cada $2\pi$, así que se escribe como suma de senos y cosenos con frecuencias múltiplos de $\omega = 2\pi/T$. El ECG se trata así porque cada latido se repite." |
| Señal no periódica | "La transformada: una señal no periódica" (latido aislado y ejemplo $e^{-5t}u(t)$). | "Un latido aislado no se repite, así que no tiene periodo fundamental. Para él usamos la transformada, que no pide periodicidad." |
| Qué función es: onda cuadrada por tramos | Escena de series: ficha de la onda cuadrada, $f(t)=A$ en $(0,\pi)$ y $-A$ en $(-\pi,0)$. | "Es una función a tramos: vale $A$ en una mitad del periodo y $-A$ en la otra. Sus coeficientes salen de las integrales sobre un periodo." |
| Qué función es: ECG por muestras | "Escena 2 · La señal con ruido" y ficha "Qué función es" de la escena de filtros: $x(t)$, el ECG medido 360 veces por segundo. | "No tenemos una fórmula cerrada del ECG: lo tenemos como muestras tomadas cada $1/360$ s. Todas las integrales se aproximan con sumas sobre esas muestras." |
| Qué función es: $e^{-5t}u(t)$ | "La transformada" (ejemplo de clase). | "Vale $e^{-5t}$ para $t\ge 0$ y cero antes. Su transformada es $F(\omega)=1/(5+i\omega)$, y podemos verificar los valores de $|F|$ en la app." |
| Para qué sirve (serie) | "Interludio · Los armónicos del ECG": barras de $a_n$ y $b_n$ y reconstrucción con $n$ términos. | "Sirve para descomponer el ECG en armónicos y reconstruirlo con pocos términos. Cada armónico tiene un tamaño y eso es lo que medimos." |
| Para qué sirve (filtros) | "Escena 4 · Los filtros" (ficha "Para qué sirve"). | "Sirve para limpiar la señal para que el médico y el detector de latidos vean bien cada latido." |
| Qué le hacemos: serie ($a_n$, $b_n$) | "Interludio · Los armónicos del ECG": panel de coeficientes. | "Calculamos $a_n$ y $b_n$ como integrales, y en la app como sumas con la FFT: $a_n=\frac{2}{N}\operatorname{Re}X[n]$ y $b_n=-\frac{2}{N}\operatorname{Im}X[n]$." |
| Qué le hacemos: transformada $F(\omega)$ | "La transformada": espectro de $F(\omega)$ del latido y del ejemplo $e^{-5t}u(t)$. | "Multiplicamos la señal por $e^{-i\omega t}$ e integramos. En la app, esa integral se aproxima con la FFT, con factor $\Delta t$." |
| Qué le hacemos: filtros $H(f)$ | "Escena 4 · Los filtros": casillas "Quitar 60 Hz", "Quitar línea base", "Quitar > 40 Hz". | "Pasamos la señal al espectro, multiplicamos por $H(f)$ para apagar las frecuencias del ruido, y volvemos al tiempo con la inversa." |
| Cómo sale la señal: suma parcial $S_N$ | "Interludio · Series de Fourier": suma de los primeros términos. "Armónicos del ECG": reconstrucción con $n$ términos. | "Con más términos la suma parcial $S_N$ se parece más a la señal. Cerca de un salto aparece el fenómeno de Gibbs: el sobrepaso de unos 9 % no desaparece." |
| Cómo sale la señal: inversa con $\omega_{\max}$ | "La transformada": reconstrucción integrando solo hasta $\omega_{\max}$. | "La inversa $f(t)=\frac{1}{2\pi}\int F(\omega)e^{i\omega t}d\omega$ reconstruye la señal. Si cortamos en $\omega_{\max}$, perdemos los detalles rápidos, como el borde del QRS." |
| Cómo sale la señal: señal filtrada y SNR | "Escena 4 · Los filtros": línea roja (filtrada) frente a la gris (con ruido), y la línea SNR antes, después y la mejora en dB. | "La señal filtrada sale de $y(t)=\mathcal{F}^{-1}\{H(f)X(f)\}$. El SNR $=10\log_{10}(P_s/P_r)$ dice cuánto mejora; el número sube al activar los filtros." |

## Recorrido sugerido (5 a 7 minutos)

1. **Plano general (1 min), "El camino completo del latido".** Mostrar el ECG desde el corazón hasta la pantalla. Decir: "Vamos a tratar la señal como una suma de frecuencias."
2. **Corazón y electrodos (30 s).** Decir: "El ECG sale de electrodos; es una señal medida, con muestras."
3. **Señal con ruido (1 min), "La señal con ruido".** Mostrar la línea gris: "Esta es la señal que medimos, con respiración, músculo y 60 Hz."
4. **Series de Fourier (1 min), "Interludio · Series de Fourier".** Mostrar la onda cuadrada y los círculos: "Cada círculo es un armónico; la suma se parece a la onda cuadrada."
5. **Armónicos del ECG (1 min), "Interludio · Los armónicos del ECG".** Mostrar $a_0/2$, $a_n$, $b_n$ y la reconstrucción con $n$ términos. Decir: "Los coeficientes salen de la FFT."
6. **Transformada (1 min), "La transformada: una señal no periódica".** Mostrar el latido aislado y $e^{-5t}u(t)$: "Un latido no se repite, así que usamos la transformada."
7. **Filtros (1 min), "Escena 4 · Los filtros".** Activar las casillas y mostrar el SNR antes y después: "Filtrar es apagar zonas del espectro y volver al tiempo."

## Preguntas probables del profesor

**1. ¿Por qué el ECG se trata como periódico?**
Porque cada latido se repite con el ritmo cardiaco. En una ventana de varios latidos, la app lo trata como si el periodo fuera la duración de la ventana. Es una aproximación: si la ventana no contiene un número entero de latidos, aparece fuga espectral: el espectro se ensucia porque la ventana corta un salto artificial en sus bordes.

**2. ¿Por qué el latido aislado usa transformada y no serie?**
La serie necesita una función que se repita con periodo $T$. Un latido aislado no se repite, así que no tiene frecuencia fundamental. La transformada no necesita periodicidad: el espectro es continuo en $\omega$.

**3. ¿Cómo calcula la app la integral?**
Con una suma de Riemann sobre las muestras: $F(\omega_k)\approx\Delta t\,e^{-i\omega_k t_0}X[k]$, calculada con la FFT en $O(N\log N)$. Se rellena con ceros para afinar $\omega_k$ (código: `web/src/fourierTransform.js`).

**4. ¿Qué pasa con Gibbs?**
Al aproximar una función con salto, la suma parcial sobrepasa el salto en unos 9 %, y ese sobrepaso no desaparece al añadir términos; solo se estrecha. Por eso el QRS, casi un salto, necesita muchos armónicos. Los filtros usan rampas coseno suaves para no añadir oscilaciones.

**5. ¿Por qué el pulso da $2\operatorname{sen}(2\omega)/\omega$ y no $4\operatorname{sen}(2\omega)/\omega$?**
Porque $F(0)$ es el área del pulso, que vale $2\cdot 2=4$. El factor 4 del apunte daría $F(0)=8$. La app usa el resultado correcto (ver la corrección en la sección 2.3 de `docs/teoria.md`).
