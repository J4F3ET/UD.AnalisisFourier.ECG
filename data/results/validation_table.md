# Validacion cruzada JS vs scipy (Fase 5)

| ID | Registro | Metrica | JS | scipy | Diferencia | Tolerancia | Resultado |
|---|---|---|---|---|---|---|---|
| C1 | 100 | HRV lf | 16.1796 | 16.1796 | 2.20e-16 | < 1e-6 (rel) | ✓ |
| C1 | 100 | HRV hf | 444.926 | 444.926 | 3.32e-15 | < 1e-6 (rel) | ✓ |
| C1 | 100 | HRV lfHf | 0.0363647 | 0.0363647 | 3.05e-15 | < 1e-6 (rel) | ✓ |
| C1 | 100 | HRV sdnn | 25.3721 | 25.3721 | 0.00e+00 | < 1e-6 (rel) | ✓ |
| C1 | 100 | HRV rmssd | 25.9634 | 25.9634 | 5.47e-16 | < 1e-6 (rel) | ✓ |
| C2 | 100 | LF/HF (Welch 512) | 0.0363647 | 0.034325 | -5.6 % | ±15 % | ✓ |
| C3 | 100 | SNR antes (notch) | 4.6784 | 4.67768 | -0.00 dB | ±0.5 dB | ✓ |
| C4 | 100 | SNR despues (notch) | 57.2403 | 101.275 | +44.04 dB (saturado ≥30 dB) | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 100 | SNR antes (highpass) | -11.0043 | -11.0099 | -0.01 dB | ±0.5 dB | ✓ |
| C4 | 100 | SNR despues (highpass) | 12.1492 | 10.6363 | -1.51 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 100 | SNR antes (lowpass) | 5.84374 | 5.8584 | +0.01 dB | ±0.5 dB | ✓ |
| C4 | 100 | SNR despues (lowpass) | 6.04398 | 6.06059 | +0.02 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 100 | SNR antes (all) | -14.5886 | -14.6534 | -0.06 dB | ±0.5 dB | ✓ |
| C4 | 100 | SNR despues (all) | -5.3507 | -5.46632 | -0.12 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C5 | 100 | FC (picos JS vs mediana RR) | 74.2268 | 74.0995 | +0.13 lpm | ±3 lpm | ✓ |
| C1 | 208 | HRV lf | 227.108 | 227.108 | 1.00e-15 | < 1e-6 (rel) | ✓ |
| C1 | 208 | HRV hf | 63.5639 | 63.5639 | 3.69e-15 | < 1e-6 (rel) | ✓ |
| C1 | 208 | HRV lfHf | 3.5729 | 3.5729 | 2.61e-15 | < 1e-6 (rel) | ✓ |
| C1 | 208 | HRV sdnn | 30.4698 | 30.4698 | 1.17e-16 | < 1e-6 (rel) | ✓ |
| C1 | 208 | HRV rmssd | 33.221 | 33.221 | 0.00e+00 | < 1e-6 (rel) | ✓ |
| C2 | 208 | LF/HF (Welch 512) | 3.5729 | 3.74054 | +4.7 % | ±15 % | ✓ |
| C3 | 208 | SNR antes (notch) | 7.02636 | 7.02589 | -0.00 dB | ±0.5 dB | ✓ |
| C4 | 208 | SNR despues (notch) | 59.5655 | 103.601 | +44.04 dB (saturado ≥30 dB) | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 208 | SNR antes (highpass) | -2.137 | -2.02371 | +0.11 dB | ±0.5 dB | ✓ |
| C4 | 208 | SNR despues (highpass) | 20.2347 | 18.7602 | -1.47 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 208 | SNR antes (lowpass) | 8.18657 | 8.19786 | +0.01 dB | ±0.5 dB | ✓ |
| C4 | 208 | SNR despues (lowpass) | 8.37943 | 8.40069 | +0.02 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C3 | 208 | SNR antes (all) | -6.06085 | -6.00191 | +0.06 dB | ±0.5 dB | ✓ |
| C4 | 208 | SNR despues (all) | 2.82052 | 2.79401 | -0.03 dB | ±3 dB o ambos ≥30 dB | ✓ |
| C5 | 208 | FC (picos JS vs mediana RR) | 105.882 | 106.931 | -1.05 lpm | ±3 lpm | ✓ |

## Sensibilidad de Welch

| Registro | JS (periodograma) | nperseg=512 rectangular | nperseg=512 trapezoidal | nperseg=256 rectangular |
|---|---|---|---|---|
| 100 | 0.036365 | 0.034325 | 0.030403 | 0.041814 |
| 208 | 3.5729 | 3.7405 | 3.5259 | 3.2283 |

## Diferencias y causas

(a) Notch: filtro ideal en frecuencia frente a IIR; ambos eliminan la senoide y la SNR satura.
(b) Pasa altas: transicion coseno de 0.5-0.8 Hz frente a Butterworth de orden 2 con -3 dB en 0.5 Hz, por eso JS quita mas deriva.
(c) Bordes: se excluye 1 s por lado porque ambos metodos tienen transitorios (reflejo en JS, padlen en filtfilt).
(d) Periodograma frente a Welch: Welch promedia segmentos de 128 s y reduce la varianza; se eligio 128 s por la recomendacion de al menos 2 min para LF.
