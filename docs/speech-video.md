# Speech del video: «Del latido al espectro»

Guion para grabar el video del proyecto. Dura unos **7 minutos** si se lee a ritmo normal (~140 palabras por minuto).

Cada bloque tiene tres partes:
- **En pantalla:** qué mostrar en la app.
- **Voz:** el texto para leer en voz alta. Está escrito para decirse, sin símbolos.
- **Checkpoint:** cuál de los requisitos del profesor cubre ese bloque.

Los bloques se pueden repartir entre los integrantes; cada uno es una toma independiente.

Requisitos del profesor y dónde se cumplen:

| Requisito | Bloques |
|---|---|
| Señal periódica | 3, 4 |
| Señal no periódica | 5 |
| Qué función es | 3, 4, 5, 6 |
| Para qué sirve | 3, 4, 5, 7 |
| Qué le hacemos (serie o transformada) | 3, 4, 5, 7 |
| Cómo sale la señal | 3, 4, 5, 7 |

**Diapositivas:** [docs/diapositivas/diapositivas.html](diapositivas/diapositivas.html). Se abren con doble clic en el navegador, se ponen a pantalla completa con F11 y se avanza con las flechas. También hay un PDF en [docs/diapositivas/diapositivas.pdf](diapositivas/diapositivas.pdf).

Una buena forma de armar el video es mostrar la diapositiva mientras empieza la voz del bloque y luego pasar a la app. Esta tabla dice qué diapositiva va con cada bloque:

| Bloque | Diapositivas |
|---|---|
| 1. Presentación y problema | 1 (portada), 2 (el problema), 3 (checkpoints) |
| 2. De dónde sale la señal | solo la app |
| 3. Onda cuadrada | 4 |
| 4. ECG periódico | 5 |
| 5. Transformada | 6 (latido aislado), 7 (comprobación con la clase) |
| 6. Ruido y espectro | 2 de nuevo, o solo la app |
| 7. Filtros | 8 |
| 8. Cierre | 9 (diagnóstico), 10 (conclusiones), 11 (créditos) |

Para regenerarlas después de cambiar textos o nombres: `node docs/diapositivas/build.mjs`.

---

## Bloque 1. Presentación y problema (0:00 – 0:50)

**En pantalla:** escena 1, «El camino completo del latido». Dejar que la cámara muestre el plano completo y luego pulsar las estaciones 1 a 6, una por una.

**Voz:**
> Hola. Nuestro proyecto se llama «Del latido al espectro» y muestra cómo el análisis de Fourier se aplica al electrocardiograma, la señal eléctrica del corazón.
>
> El problema es este: cuando un médico mide un electrocardiograma, la señal llega mezclada con ruido. Está la respiración, el movimiento de los músculos, los electrodos y la corriente eléctrica de la casa, que vibra a 60 hertz. Para ver bien cada latido hay que separar lo que es corazón de lo que es ruido.
>
> En este plano se ve el camino completo. El corazón late, la señal se mide muchas veces por segundo, se convierte en números, y con Fourier la descomponemos en frecuencias para entenderla y limpiarla. Usamos datos médicos reales de la base MIT-BIH de PhysioNet.

---

## Bloque 2. De dónde sale la señal (0:50 – 1:20)

**En pantalla:** escena 2, «El corazón». Mostrar el corazón latiendo y los electrodos con los cables encendiéndose.

**Voz:**
> El corazón genera un pequeño voltaje en cada latido. Los electrodos lo captan y el aparato lo mide trescientas sesenta veces por segundo. Lo que tenemos al final no es una fórmula, sino una lista de mediciones tomadas cada uno sobre trescientos sesenta segundos. Ese detalle es importante: todas las integrales de Fourier que vimos en clase las vamos a calcular como sumas sobre esas muestras.

---

## Bloque 3. Señal periódica: la serie de Fourier (1:20 – 2:30)

**En pantalla:**
1. Escena 3, «Series de Fourier». Mostrar los círculos girando y la onda cuadrada formándose.
2. Abrir el panel. En la ficha «Checkpoints del proyecto», señalar con el cursor cada sección.
3. Al final, mover el deslizador de términos de 1 a 10 para que la suma se parezca cada vez más a la cuadrada.

**Voz:**
> Empezamos con una señal periódica, la onda cuadrada.
>
> **Qué función es:** vale uno coma seis durante media vuelta y menos uno coma seis la otra media, y se repite cada dos pi. Aquí está escrita por tramos.
>
> **Qué le hacemos:** le aplicamos la serie de Fourier. Calculamos sus coeficientes con la integral de clase: be sub ene es uno sobre pi por la integral de la función por el seno de ene te. El resultado es cuatro A sobre ene pi para los ene impares, y los a sub ene valen cero porque la función es impar.
>
> **Cómo sale la señal:** cada círculo que gira es un término de la serie. Al sumar más términos, la curva roja se parece cada vez más a la cuadrada. Cerca de los saltos queda un pico de casi nueve por ciento que no desaparece: es el fenómeno de Gibbs.
>
> **Para qué sirve:** es la idea base de todo el proyecto. Si hasta una señal con saltos se puede armar sumando senos, el electrocardiograma también.

---

## Bloque 4. El ECG como señal periódica (2:30 – 3:40)

**En pantalla:**
1. Escena 4, «Los armónicos del ECG». Mostrar las barras de a sub ene y be sub ene.
2. Abrir la ficha y señalar las fórmulas de los coeficientes y la de la suma parcial con sus valores.
3. Mover el deslizador de armónicos de pocos a muchos y mostrar cómo la reconstrucción recupera el latido.

**Voz:**
> Ahora la señal real. Tomamos una ventana de cinco coma sesenta y nueve segundos del electrocardiograma y suponemos que se repite: la tratamos como periódica, con omega igual a dos pi sobre te.
>
> **Qué función es:** no tiene fórmula. Son las muestras reales del registro, tomadas trescientas sesenta veces por segundo.
>
> **Qué le hacemos:** calculamos a sub cero, a sub ene y be sub ene con las mismas integrales de clase. Como tenemos muestras, la integral se vuelve una suma: por eso aparece el factor dos sobre ene. La app hace esa suma con la transformada rápida de Fourier.
>
> **Cómo sale la señal:** aquí está la suma parcial escrita con los coeficientes reales. Con pocos armónicos sale una curva suave que solo sigue el ritmo; al sumar más armónicos aparecen los picos de cada latido.
>
> **Para qué sirve:** los primeros armónicos dan la forma lenta y la frecuencia cardiaca, y los altos dan los picos rápidos del latido.

---

## Bloque 5. Señal no periódica: la transformada (3:40 – 5:00)

**En pantalla:**
1. Escena 5, «La transformada: una señal no periódica», en modo «Latido real». Mostrar arriba el latido aislado, al medio la transformada y abajo la señal que sale.
2. Mover el deslizador omega máximo de 250 a 20 y mostrar cómo la señal de abajo se suaviza y pierde el pico.
3. Cambiar el selector a «Ejemplo de clase» y mostrar la tabla «Clase vs app».

**Voz:**
> Un solo latido aislado no se repite: es una señal no periódica. Para ella la serie no sirve, porque necesita un periodo. Usamos la transformada de Fourier.
>
> **Qué función es:** el latido real, medido trescientas sesenta veces por segundo, y que vale cero fuera de él.
>
> **Qué le hacemos:** le aplicamos la transformada. Efe de omega es la integral de la señal por e a la menos i omega te. La app calcula esa integral sumando las muestras multiplicadas por delta te.
>
> **Cómo sale la señal:** abajo devolvemos la señal con la transformada inversa, pero integrando solo hasta una frecuencia máxima. Si bajamos ese límite, el latido sale más suave y pierde el pico. Así se ve que los detalles rápidos viven en las frecuencias altas.
>
> **Para qué sirve:** para saber qué frecuencias forman un latido. Eso define qué banda hay que conservar cuando filtramos.
>
> Para comprobar que el cálculo es correcto, usamos el ejemplo de clase: e a la menos cinco te por el escalón unitario, cuya transformada es uno sobre cinco más i omega. La tabla compara los valores del profesor con los de la app, y coinciden: cero coma dos, cero coma uno nueve seis cuatro dos, y cero coma uno cuatro cuatro tres.

---

## Bloque 6. El ruido y su espectro (5:00 – 5:45)

**En pantalla:**
1. Escena 6, «La señal con ruido». Subir los deslizadores de respiración, músculo y 60 hertz.
2. Escena 7, «El espectro». Señalar dónde aparece cada ruido.

**Voz:**
> Ahora mezclamos el electrocardiograma con ruido real. En el tiempo todo se ve enredado, pero en el espectro cada ruido vive en su propia zona. La respiración está en las frecuencias muy bajas, el músculo en las altas, y la red eléctrica es un pico exacto en sesenta hertz. Eso es lo que hace útil a Fourier: lo que en el tiempo está mezclado, en frecuencia está separado.

---

## Bloque 7. Aplicación: los filtros (5:45 – 6:35)

**En pantalla:**
1. Escena 8, «Los filtros». Abrir la ficha y señalar las fórmulas.
2. Activar una por una las casillas «Quitar 60 Hz», «Quitar línea base» y «Quitar > 40 Hz».
3. Mostrar cómo sube el SNR en la sección «Cómo sale la señal».

**Voz:**
> Esta es la aplicación.
>
> **Qué le hacemos:** pasamos la señal al espectro con la transformada, la multiplicamos por un filtro que vale cero en las zonas de ruido y uno en el resto, y volvemos al tiempo con la transformada inversa.
>
> **Cómo sale la señal:** la línea roja es la señal limpia. La mejora se mide con la relación señal a ruido en decibelios, y el número sube cada vez que activamos un filtro.
>
> **Para qué sirve:** para que el médico, y el detector automático de latidos, vean bien cada latido.

---

## Bloque 8. Resultado y cierre (6:35 – 7:15)

**En pantalla:** escena 9, «El diagnóstico». Mostrar la frecuencia cardiaca y cambiar el registro de 100 (normal) a 208 (arritmia).

**Voz:**
> Con la señal limpia la app detecta cada latido, calcula la frecuencia cardiaca y compara un corazón normal con uno con arritmia.
>
> En resumen: usamos la serie de Fourier para señales periódicas, como la onda cuadrada y el electrocardiograma visto como algo que se repite, y la transformada para una señal no periódica, como un latido aislado. Comprobamos los cálculos contra los ejemplos de clase, y lo aplicamos a un problema real: limpiar y entender la señal del corazón.
>
> Gracias.

---

## Consejos para grabar

- **Dónde:** abrir la app en http://192.168.1.20 (o http://100.121.142.40 por Tailscale) en pantalla completa (F11) con el navegador al 100 % de zoom.
- **Resolución:** grabar en 1920 × 1080 con OBS Studio. Si la computadora va lenta, pulsar **B** para la calidad baja.
- **Fórmulas:** antes de leer cada ficha, desplegar el panel y bajar hasta la ficha, para que las fórmulas se vean grandes. Detenerse unos segundos en cada una: es lo que el profesor quiere ver.
- **Audio:** grabar la voz aparte, bloque por bloque, en un lugar sin eco, y montarla luego sobre la imagen. Así un error obliga a repetir solo ese bloque.
- **Ritmo:** mover los deslizadores despacio, mientras se dice lo que cambia.
- **Si el video debe ser más corto (≈ 5 min):** quitar el bloque 2 y dejar el bloque 6 en una sola frase.
