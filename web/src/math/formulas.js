// Funciones PURAS que devuelven cadenas LaTeX.
// No importan KaTeX: se pueden probar con node (ver formulas.test.js).
// Notación del curso: \operatorname{sen} (no \sin), serie con a_0/2,
// omega = 2*pi/T, y transformada con e^{-i omega t}.

/**
 * Número con `d` decimales. Usa "-" como signo y nunca devuelve "-0.000".
 */
export function num(v, d = 3) {
  const s = Number(v).toFixed(d);
  return /^-0(\.0*)?$/.test(s) ? s.slice(1) : s;
}

/**
 * Término con signo para encadenar sumas: "+ 0.123\,body" o "- 0.123\,body".
 * El signo se decide sobre el valor ya redondeado.
 */
export function signedTerm(coef, body, d = 3) {
  const r = num(coef, d);
  if (r.startsWith("-")) return String.raw`- ${r.slice(1)}\,${body}`;
  return String.raw`+ ${r}\,${body}`;
}

/** Onda cuadrada: f(t) = A en (0, pi), -A en (-pi, 0), periodo 2*pi. */
export function squareWaveTex(A = "A") {
  return String.raw`f(t)=\begin{cases} ${A}, & 0<t<\pi \\ -${A}, & -\pi<t<0 \end{cases},\quad f(t+2\pi)=f(t)`;
}

/** Coeficientes de la onda cuadrada: solo b_n, con 4A/(n pi) para n impar. */
export function squareCoefTex() {
  return String.raw`b_n=\frac{1}{\pi}\int_{-\pi}^{\pi} f(t)\operatorname{sen}(nt)\,dt=\frac{4A}{n\pi}\ (n\ \text{impar}),\quad a_n=0`;
}

/**
 * Suma parcial de la onda cuadrada hasta N.
 * Con A simbólica muestra la forma general; con A numérica muestra los
 * primeros términos con su coeficiente. Como máximo 3 términos.
 */
export function squarePartialSumTex(N, A = "A") {
  const general = String.raw`S_{${N}}(t)&=\frac{4A}{\pi}\sum_{n\ \text{impar}}^{${N}}\frac{\operatorname{sen}(nt)}{n}`;
  const odds = [];
  for (let n = 1; n <= N; n += 2) odds.push(n);
  const shown = odds.slice(0, 3);
  const more = odds.length > shown.length ? String.raw`+\cdots` : "";

  let expansion;
  if (typeof A === "number") {
    const parts = shown.map((n, i) => {
      const c = (4 * A) / (Math.PI * n);
      const body = String.raw`\operatorname{sen}(${n === 1 ? "t" : `${n}t`})`;
      return i === 0 ? String.raw`${num(c)}\,${body}` : signedTerm(c, body);
    });
    expansion = [...parts, more].filter(Boolean).join(" ");
  } else {
    const parts = shown.map((n, i) => {
      const body = String.raw`\operatorname{sen}(${n === 1 ? "t" : `${n}t`})`;
      const term = n === 1 ? body : String.raw`\frac{${body}}{${n}}`;
      return i === 0 ? term : `+ ${term}`;
    });
    expansion = String.raw`\frac{4A}{\pi}\left[${parts.join(" ")}${more}\right]`;
  }

  return String.raw`\begin{aligned} ${general} \\ &=${expansion} \end{aligned}`;
}

/** Periodo y frecuencia angular: f(t+T)=f(t), omega = 2*pi/T. */
export function periodicTex(T) {
  const tStr = Number(T).toFixed(2);
  const w = num((2 * Math.PI) / Number(T), 3);
  return String.raw`f(t+T)=f(t),\quad T=${tStr}\ \text{s},\quad \omega=\frac{2\pi}{T}=${w}\ \text{rad/s}`;
}

/** Serie de Fourier trigonometrica. */
export function seriesTex() {
  return String.raw`f(t)=\frac{a_0}{2}+\sum_{n=1}^{\infty}\left[a_n\cos(n\omega t)+b_n\operatorname{sen}(n\omega t)\right]`;
}

/** Coeficientes como integrales sobre un periodo. */
export function coefTex() {
  return String.raw`a_n=\frac{2}{T}\int_{0}^{T} f(t)\cos(n\omega t)\,dt,\quad b_n=\frac{2}{T}\int_{0}^{T} f(t)\operatorname{sen}(n\omega t)\,dt`;
}

/**
 * Version discreta de los coeficientes. Es la integral con Δt = T/N:
 * (2/T) * sum f(t_k) * Δt = (2/N) * sum f(t_k).
 */
export function discreteCoefTex() {
  return String.raw`a_n\approx\frac{2}{N}\sum_{k=0}^{N-1} f(t_k)\cos(n\omega t_k),\quad b_n\approx\frac{2}{N}\sum_{k=0}^{N-1} f(t_k)\operatorname{sen}(n\omega t_k)`;
}

/**
 * Suma parcial de la serie con los coeficientes a (a[0] = a_0) y b.
 * Muestra hasta `k` armónicos y "+\cdots" si N > k.
 */
export function partialSumTex(N, a, b, k = 2) {
  const head = num((a[0] ?? 0) / 2);
  const terms = [];
  const harmonics = Math.min(k, N);
  for (let n = 1; n <= harmonics; n++) {
    const arg = n === 1 ? String.raw`\omega t` : String.raw`${n}\omega t`;
    terms.push(signedTerm(a[n] ?? 0, String.raw`\cos(${arg})`));
    terms.push(signedTerm(b[n] ?? 0, String.raw`\operatorname{sen}(${arg})`));
  }
  const more = N > k ? String.raw`+\cdots` : "";
  // Un renglon por armonico, alineados en el "=", para que quepa en el panel.
  const rows = [String.raw`S_{${N}}(t)&=${head}`];
  for (let i = 0; i < terms.length; i += 2) {
    const last = i + 2 >= terms.length;
    rows.push(String.raw`&\quad ${terms[i]} ${terms[i + 1]}${last && more ? ` ${more}` : ""}`);
  }
  if (terms.length === 0 && more) rows.push(String.raw`&\quad ${more}`);
  return String.raw`\begin{aligned} ${rows.join(" \\\\ ")} \end{aligned}`;
}

/** Transformada de Fourier. */
export function transformTex() {
  return String.raw`F(\omega)=\int_{-\infty}^{\infty} f(t)e^{-i\omega t}\,dt`;
}

/** Transformada inversa. */
export function inverseTex() {
  return String.raw`f(t)=\frac{1}{2\pi}\int_{-\infty}^{\infty}F(\omega)e^{i\omega t}\,d\omega`;
}

/** Inversa integrando solo en [-omegaMax, omegaMax]. */
export function inverseBandTex(omegaMax) {
  const w = num(omegaMax, 2);
  return String.raw`f(t)\approx\frac{1}{2\pi}\int_{-${w}}^{${w}}F(\omega)e^{i\omega t}\,d\omega`;
}

/** Exponencial decreciente causal: f(t) = e^{-a t} u(t). */
export function expDecayTex(a = 5) {
  return String.raw`f(t)=e^{-${a}t}u(t)`;
}

/** Transformada y modulo de la exponencial decreciente. */
export function expDecayResultTex(a = 5) {
  const a2 = a * a;
  return String.raw`F(\omega)=\frac{1}{${a}+i\omega},\quad |F(\omega)|=\frac{1}{\sqrt{${a2}+\omega^2}}`;
}

/** Muestreo: f(t_k) con Δt = 1/fs. */
export function sampledTex(fs) {
  return String.raw`f(t_k),\ t_k=k\,\Delta t,\ \Delta t=\frac{1}{f_s}=\frac{1}{${fs}}\ \text{s}`;
}

/** Flujo del filtrado en frecuencia. */
export function filterTex() {
  return String.raw`X(f)=\mathcal{F}\{x\},\quad Y(f)=H(f)\,X(f),\quad y(t)=\mathcal{F}^{-1}\{Y\}`;
}
