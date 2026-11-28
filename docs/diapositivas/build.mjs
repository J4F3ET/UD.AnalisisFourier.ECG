// Genera las diapositivas del video: diapositivas.html (pantalla completa, flechas)
// y diapositivas.pdf (una pagina 1920x1080 por diapositiva).
// Uso (desde la raiz del repo):  node docs/diapositivas/build.mjs
// Las graficas se calculan con el mismo codigo de la app (web/src) y las formulas
// se dibujan con KaTeX local: no hace falta internet.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const WEB = path.join(ROOT, "web");
const imp = (p) => import(new URL(`file:///${path.join(WEB, p).replace(/\\/g, "/")}`).href);

const katex = (await imp("node_modules/katex/dist/katex.mjs")).default;
const { isolateBeat, pickNormalBeat } = await imp("src/beat.js");
const { transformSamples, inverseBandLimited, analytic, sampleFunction } = await imp("src/fourierTransform.js");
const { mixSignal } = await imp("src/dsp/noise.js");
const { spectralFilter, notch, highpass, lowpass, combine, snrDb } = await imp("src/dsp/filters.js");
const { analyzeRecord } = await imp("src/analysis.js");
const { trigCoefficients, reconstruct } = await imp("src/fourierCoefficients.js");

const load = (n) => JSON.parse(fs.readFileSync(path.join(WEB, "public/data", `${n}.json`), "utf8"));
const rec100 = load("100");
const rec208 = load("208");
const noises = { bw: load("noise_bw").samples, ma: load("noise_ma").samples, em: load("noise_em").samples };

// ---------- utilidades ----------
const m = (tex) => katex.renderToString(tex, { throwOnError: true, output: "html" });
const M = (tex) => katex.renderToString(tex, { throwOnError: true, displayMode: true, output: "html" });
const fmt = (v, d = 1) => v.toFixed(d).replace(".", ",");

const C = { signal: "#ff5a73", cyan: "#4dc3ff", gold: "#ffd166", green: "#7bd88f", gray: "#8b93a7", violet: "#b392f0" };

// Grafica SVG simple: series = [{ x, y, color, width, dash, dots }]
function plot(series, { w = 760, h = 300, xr, yr, xTicks = [], yZero = false, xLabel = "", label = "" } = {}) {
  const pad = { l: 44, r: 44, t: 32, b: 34 };
  const X = (x) => pad.l + ((x - xr[0]) / (xr[1] - xr[0])) * (w - pad.l - pad.r);
  const Y = (y) => h - pad.b - ((y - yr[0]) / (yr[1] - yr[0])) * (h - pad.t - pad.b);
  let out = `<svg viewBox="0 0 ${w} ${h}" class="plot">`;
  out += `<line x1="${pad.l}" y1="${h - pad.b}" x2="${w - pad.r}" y2="${h - pad.b}" stroke="#2a3246" stroke-width="2"/>`;
  if (yZero) out += `<line x1="${pad.l}" y1="${Y(0)}" x2="${w - pad.r}" y2="${Y(0)}" stroke="#2a3246" stroke-width="1.5" stroke-dasharray="4 6"/>`;
  for (const t of xTicks) {
    out += `<line x1="${X(t.v)}" y1="${h - pad.b}" x2="${X(t.v)}" y2="${h - pad.b + 6}" stroke="#4a5370" stroke-width="2"/>`;
    out += `<text x="${X(t.v)}" y="${h - 8}" text-anchor="middle" class="tick">${t.t}</text>`;
  }
  if (xLabel) out += `<text x="${w - pad.r}" y="${h - pad.b - 8}" text-anchor="end" class="axis">${xLabel}</text>`;
  if (label) out += `<text x="${pad.l}" y="18" class="axis">${label}</text>`;
  for (const s of series) {
    if (s.dots) {
      for (let i = 0; i < s.x.length; i++) out += `<circle cx="${X(s.x[i]).toFixed(1)}" cy="${Y(s.y[i]).toFixed(1)}" r="${s.r ?? 5}" fill="${s.color}"/>`;
      continue;
    }
    const pts = [];
    for (let i = 0; i < s.x.length; i++) {
      const y = Math.max(yr[0], Math.min(yr[1], s.y[i]));
      pts.push(`${X(s.x[i]).toFixed(1)},${Y(y).toFixed(1)}`);
    }
    out += `<polyline points="${pts.join(" ")}" fill="none" stroke="${s.color}" stroke-width="${s.width ?? 3}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""} opacity="${s.opacity ?? 1}"/>`;
  }
  return out + "</svg>";
}
const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
function decimate(x, y, max = 900) {
  const step = Math.max(1, Math.floor(x.length / max));
  const X = [], Y = [];
  for (let i = 0; i < x.length; i += step) { X.push(x[i]); Y.push(y[i]); }
  return { x: X, y: Y };
}

// ---------- datos de las graficas ----------
const fs0 = rec100.fs;
// 1) ECG limpio vs con ruido (3 s)
const N3 = 3 * fs0, OFF = 2 * fs0;
const clean = rec100.samples.slice(OFF, OFF + N3);
const gains = { bw: 0.6, ma: 0.35, em: 0, powerline: 0.25 };
const noisyFull = mixSignal(rec100.samples, noises, gains, fs0);
const noisy = noisyFull.slice(OFF, OFF + N3);
const t3 = range(0, 3, N3);

// 2) Onda cuadrada y S_5 (A = 1.6)
const A = 1.6;
const tq = range(-Math.PI, 3 * Math.PI, 900);
const sq = tq.map((t) => (Math.sin(t) >= 0 ? A : -A));
const S = (N) => tq.map((t) => { let s = 0; for (let n = 1; n <= N; n += 2) s += ((4 * A) / (Math.PI * n)) * Math.sin(n * t); return s; });

// 3) ECG ventana 2048 y reconstruccion con 5 y 40 armonicos
const W = 2048;
const win = rec100.samples.slice(OFF, OFF + W);
const coefs = trigCoefficients(Float64Array.from(win));
const tw = range(0, W / fs0, W);
const rec5 = reconstruct(coefs, 5), rec40 = reconstruct(coefs, 40);

// 4) Latido aislado, |F(w)| y reconstruccion hasta w_max = 60 rad/s
const bi = pickNormalBeat(rec100);
const beat = isolateBeat(rec100, bi);
const FT = transformSamples(beat.f, beat.dt, { t0: beat.t0, padTo: 4096 });
const wMaxPlot = 250;
const kMax = FT.omega.findIndex((w) => w > wMaxPlot);
const back60 = inverseBandLimited(beat.f, beat.dt, 60);

// 5) Ejemplo de clase e^{-5t}u(t)
const ex = analytic.expDecay(5);
const smp = sampleFunction((t) => (t === 0 ? 0.5 : ex.f(t)), 0, 8, 1e-3);
const FTc = transformSamples(smp.f, 1e-3, { padTo: 2 ** 20 });
const interp = (spec, w) => { const dw = spec.omega[1]; const k = Math.floor(w / dw); const a = (w - k * dw) / dw; return spec.mag[k] * (1 - a) + spec.mag[k + 1] * a; };
// Columna "clase": los valores tal como estan en el apunte del 7 de noviembre.
const CLASE = [0.2, 0.19642, 0.14437];
const tabla = [0, 0.959, 4.794].map((w, i) => ({ w, clase: CLASE[i], app: interp(FTc, w) }));
const wc = range(0, 40, 400);
const wdots = range(0, 40, 21);

// 6) Filtros: SNR antes y despues
const gainsAll = combine(notch(), highpass(), lowpass());
const seg = 20 * fs0;
const cleanSeg = rec100.samples.slice(0, seg);
const noisySeg = noisyFull.slice(0, seg);
const filtered = spectralFilter(noisySeg, fs0, gainsAll);
const reference = spectralFilter(cleanSeg, fs0, gainsAll);
const snrAntes = snrDb(cleanSeg, noisySeg);
const snrDespues = snrDb(reference, filtered);
const filtWin = filtered.slice(OFF, OFF + N3);

// 7) Diagnostico
const a100 = analyzeRecord(rec100), a208 = analyzeRecord(rec208);

// ---------- diapositivas ----------
const slides = [];
const add = (cls, html) => slides.push(`<section class="slide ${cls}">${html}</section>`);
const ecgDeco = (() => { const s = decimate(t3, clean, 700); return plot([{ ...s, color: C.signal, width: 4 }], { w: 1920, h: 260, xr: [0, 3], yr: [-0.8, 1.6] }); })();

add("title", `
  <div class="kicker">Análisis de Fourier · Proyecto final</div>
  <h1>Del latido al espectro</h1>
  <p class="lead">Serie y transformada de Fourier aplicadas al electrocardiograma</p>
  <div class="deco">${ecgDeco}</div>
  <p class="who">Equipo: ______________________ · Prof. Ricardo De Armas Costa · 2026</p>`);

add("", `
  <h2>El problema: el ECG llega con ruido</h2>
  <div class="cols">
    <div>
      <ul class="big">
        <li><b class="c-cyan">Respiración</b>: la línea base sube y baja (&lt; 0,5 Hz)</li>
        <li><b class="c-violet">Músculo</b>: temblor rápido (&gt; 40 Hz)</li>
        <li><b class="c-gold">Red eléctrica</b>: 60 Hz exactos</li>
      </ul>
      <p class="note">Datos médicos reales: MIT-BIH Arrhythmia Database (PhysioNet), medidos 360 veces por segundo.</p>
    </div>
    <div class="stack">
      ${plot([decimate(t3, clean, 900)].map((s) => ({ ...s, color: C.signal, width: 3 })), { w: 820, h: 250, xr: [0, 3], yr: [-1, 2], label: "ECG limpio (registro 100)", xTicks: [0, 1, 2, 3].map((v) => ({ v, t: `${v} s` })) })}
      ${plot([decimate(t3, noisy, 900)].map((s) => ({ ...s, color: C.gray, width: 2.5 })), { w: 820, h: 250, xr: [0, 3], yr: [-1.5, 2.2], label: "El mismo ECG con ruido", xTicks: [0, 1, 2, 3].map((v) => ({ v, t: `${v} s` })) })}
    </div>
  </div>`);

add("", `
  <h2>Lo que pidió el profesor y dónde está</h2>
  <table class="grid">
    <tr><th>Checkpoint</th><th>Dónde lo mostramos</th></tr>
    <tr><td>Señal periódica</td><td>Onda cuadrada · ECG tratado como periódico</td></tr>
    <tr><td>Señal no periódica</td><td>Un latido aislado · ejemplo de clase ${m("e^{-5t}u(t)")}</td></tr>
    <tr><td>Qué función es</td><td>Cada señal escrita en notación matemática</td></tr>
    <tr><td>Para qué sirve</td><td>Separar el corazón del ruido</td></tr>
    <tr><td>Qué le hacemos</td><td>Serie de Fourier ${m("(a_n,\\,b_n)")} · transformada ${m("F(\\omega)")}</td></tr>
    <tr><td>Cómo sale la señal</td><td>Suma parcial ${m("S_N")} · inversa · señal filtrada</td></tr>
  </table>`);

add("", `
  <div class="tag">Señal periódica · serie de Fourier</div>
  <h2>La onda cuadrada</h2>
  <div class="cols">
    <div class="math">
      <p class="q">Qué función es</p>
      ${M("f(t)=\\begin{cases}1.6, & 0<t<\\pi\\\\ -1.6, & -\\pi<t<0\\end{cases},\\quad f(t+2\\pi)=f(t)")}
      <p class="q">Qué le hacemos</p>
      ${M("b_n=\\frac{1}{\\pi}\\int_{-\\pi}^{\\pi} f(t)\\operatorname{sen}(nt)\\,dt=\\frac{4A}{n\\pi}\\ (n\\ \\text{impar}),\\quad a_n=0")}
      <p class="q">Cómo sale la señal</p>
      ${M("S_N(t)=\\frac{4A}{\\pi}\\sum_{n\\ \\text{impar}}^{N}\\frac{\\operatorname{sen}(nt)}{n}")}
    </div>
    <div>
      ${plot([{ x: tq, y: sq, color: C.gold, width: 2.5, dash: "8 8", opacity: 0.8 }, { x: tq, y: S(1), color: C.cyan, width: 2.5, opacity: 0.7 }, { x: tq, y: S(5), color: C.violet, width: 2.5, opacity: 0.85 }, { x: tq, y: S(25), color: C.signal, width: 3.5 }], { w: 840, h: 460, xr: [-Math.PI, 3 * Math.PI], yr: [-2.3, 2.3], yZero: true, xTicks: [{ v: -Math.PI, t: "−π" }, { v: 0, t: "0" }, { v: Math.PI, t: "π" }, { v: 2 * Math.PI, t: "2π" }, { v: 3 * Math.PI, t: "3π" }] })}
      <p class="legend"><span class="c-gold">— f(t)</span> <span class="c-cyan">— S₁</span> <span class="c-violet">— S₅</span> <span class="c-signal">— S₂₅</span></p>
      <p class="note">Cerca del salto queda un sobrepaso de ~9 % que no desaparece: fenómeno de Gibbs.</p>
    </div>
  </div>`);

add("", `
  <div class="tag">Señal periódica · serie de Fourier</div>
  <h2>El ECG tratado como periódico</h2>
  <div class="cols">
    <div class="math">
      <p class="q">Qué función es</p>
      <p>Las muestras reales ${m("f(t_k)")}, con ${m("\\Delta t=1/360\\ \\text{s}")}; la ventana de ${m("T=5.69\\ \\text{s}")} se supone repetida.</p>
      <p class="q">Qué le hacemos</p>
      ${M("a_n=\\frac{2}{T}\\int_0^T f(t)\\cos(n\\omega t)\\,dt\\ \\approx\\ \\frac{2}{N}\\sum_{k=0}^{N-1} f(t_k)\\cos(n\\omega t_k)")}
      ${M("b_n=\\frac{2}{T}\\int_0^T f(t)\\operatorname{sen}(n\\omega t)\\,dt,\\qquad \\omega=\\frac{2\\pi}{T}")}
      <p class="q">Cómo sale la señal</p>
      ${M("S_N(t)=\\frac{a_0}{2}+\\sum_{n=1}^{N}\\left[a_n\\cos(n\\omega t)+b_n\\operatorname{sen}(n\\omega t)\\right]")}
    </div>
    <div class="stack">
      ${plot([{ ...decimate(tw, win), color: C.gray, width: 2, opacity: 0.6 }, { ...decimate(tw, rec5), color: C.cyan, width: 3.5 }], { w: 840, h: 230, xr: [0, W / fs0], yr: [-1.2, 1.8], label: "Con 5 armónicos: solo el ritmo" })}
      ${plot([{ ...decimate(tw, win), color: C.gray, width: 2, opacity: 0.6 }, { ...decimate(tw, rec40), color: C.signal, width: 3 }], { w: 840, h: 230, xr: [0, W / fs0], yr: [-1.2, 1.8], label: "Con 40 armónicos: aparecen los latidos", xTicks: [0, 1, 2, 3, 4, 5].map((v) => ({ v, t: `${v} s` })) })}
    </div>
  </div>`);

add("", `
  <div class="tag tag-cyan">Señal no periódica · transformada de Fourier</div>
  <h2>Un latido aislado no se repite</h2>
  <div class="cols">
    <div class="math">
      <p class="q">Qué función es</p>
      <p>Un latido real, ${m("-0.25\\le t\\le 0.45\\ \\text{s}")}; fuera de él ${m("f(t)=0")}. Sin periodo: la serie no sirve.</p>
      <p class="q">Qué le hacemos</p>
      ${M("F(\\omega)=\\int_{-\\infty}^{\\infty} f(t)\\,e^{-i\\omega t}\\,dt\\ \\approx\\ \\Delta t\\sum_k f(t_k)\\,e^{-i\\omega t_k}")}
      <p class="q">Cómo sale la señal</p>
      ${M("f(t)\\approx\\frac{1}{2\\pi}\\int_{-\\omega_{\\max}}^{\\omega_{\\max}} F(\\omega)\\,e^{i\\omega t}\\,d\\omega")}
    </div>
    <div class="stack">
      ${plot([{ x: Array.from(beat.t), y: Array.from(beat.f), color: C.cyan, width: 3.5 }], { w: 840, h: 200, xr: [-0.25, 0.45], yr: [-0.5, 1.5], label: "f(t): un latido (mV)", xTicks: [-0.2, 0, 0.2, 0.4].map((v) => ({ v, t: `${fmt(v)} s` })) })}
      ${plot([{ x: Array.from(FT.omega.slice(0, kMax)), y: Array.from(FT.mag.slice(0, kMax)), color: C.gold, width: 3.5 }], { w: 840, h: 200, xr: [0, wMaxPlot], yr: [0, Math.max(...FT.mag) * 1.1], label: "|F(ω)|: cuánto de cada frecuencia", xTicks: [0, 50, 100, 150, 200, 250].map((v) => ({ v, t: `${v} rad/s` })) })}
      ${plot([{ x: Array.from(beat.t), y: Array.from(beat.f), color: C.gray, width: 2, opacity: 0.5 }, { x: Array.from(beat.t), y: Array.from(back60), color: C.signal, width: 3.5 }], { w: 840, h: 200, xr: [-0.25, 0.45], yr: [-0.5, 1.5], label: "Vuelve con ω_max = 60 rad/s: más suave, pierde el pico" })}
    </div>
  </div>`);

add("", `
  <div class="tag tag-cyan">Comprobación con la clase</div>
  <h2>${m("e^{-5t}u(t)\\ \\longrightarrow\\ F(\\omega)=\\dfrac{1}{5+i\\omega}")}</h2>
  <div class="cols">
    <div>
      <table class="grid num">
        <tr><th>${m("\\omega")} (rad/s)</th><th>Clase ${m("|F(\\omega)|")}</th><th>App</th></tr>
        ${tabla.map((r) => `<tr><td>${r.w.toFixed(3)}</td><td>${r.clase.toFixed(5)}</td><td class="c-green">${r.app.toFixed(5)}</td></tr>`).join("")}
      </table>
      <p class="note">${m("|F(\\omega)|=1/\\sqrt{25+\\omega^2}")}. La app suma muestras cada ${m("\\Delta t=0.001")} s y coincide con la fórmula (en ${m("\\omega=4.794")} el valor exacto es 0.144364; el apunte redondea a 0.14437).</p>
      <p class="q">Pulso ${m("|t|\\le 2")}</p>
      ${M("\\int_{-2}^{2}e^{-i\\omega t}\\,dt=\\frac{e^{2i\\omega}-e^{-2i\\omega}}{i\\omega}=\\frac{2\\operatorname{sen}(2\\omega)}{\\omega},\\qquad F(0)=4")}
    </div>
    <div>
      ${plot([{ x: wc, y: wc.map((w) => ex.F(w).mag), color: C.gold, width: 4 }, { x: wdots, y: wdots.map((w) => interp(FTc, w)), color: C.green, dots: true, r: 7 }], { w: 840, h: 460, xr: [0, 40], yr: [0, 0.22], label: "|F(ω)|", xTicks: [0, 10, 20, 30, 40].map((v) => ({ v, t: `${v}` })), xLabel: "ω (rad/s)" })}
      <p class="legend"><span class="c-gold">— fórmula del profesor</span> <span class="c-green">● cálculo de la app</span></p>
    </div>
  </div>`);

add("", `
  <div class="tag tag-green">Aplicación</div>
  <h2>Filtrar es apagar zonas del espectro</h2>
  <div class="cols">
    <div class="math">
      <p class="q">Qué le hacemos</p>
      ${M("X(f)=\\mathcal{F}\\{x\\},\\quad Y(f)=H(f)\\,X(f),\\quad y(t)=\\mathcal{F}^{-1}\\{Y\\}")}
      <ul>
        <li>Quitar 60 Hz (red eléctrica)</li>
        <li>Quitar &lt; 0,5 Hz (respiración)</li>
        <li>Quitar &gt; 40 Hz (músculo)</li>
      </ul>
      <p class="q">Cómo sale la señal</p>
      ${M("\\mathrm{SNR}_{dB}=10\\log_{10}\\frac{P_s}{P_r}")}
      <p class="kpi"><span>${fmt(snrAntes)} dB</span> → <span class="c-green">${fmt(snrDespues)} dB</span></p>
    </div>
    <div class="stack">
      ${plot([{ ...decimate(t3, noisy, 900), color: C.gray, width: 2.5 }], { w: 840, h: 280, xr: [0, 3], yr: [-1.5, 2.2], label: "Antes: con ruido" })}
      ${plot([{ ...decimate(t3, filtWin, 900), color: C.signal, width: 3 }], { w: 840, h: 280, xr: [0, 3], yr: [-1.5, 2.2], label: "Después: filtrada", xTicks: [0, 1, 2, 3].map((v) => ({ v, t: `${v} s` })) })}
    </div>
  </div>`);

add("", `
  <div class="tag tag-green">Resultado</div>
  <h2>Con la señal limpia, el diagnóstico</h2>
  <div class="cards">
    <div class="card"><div class="k">Registro 100 · ritmo normal</div><div class="v">${Math.round(a100.hrPeaks)} <small>lpm</small></div><p>Latidos detectados: ${(a100.detector.sensitivity * 100).toFixed(0)} %<br>LF/HF: ${fmt(a100.hrvAnnotated.lfHf, 2)}</p></div>
    <div class="card"><div class="k">Registro 208 · arritmia</div><div class="v">${Math.round(a208.hrPeaks)} <small>lpm</small></div><p>Latidos detectados: ${(a208.detector.sensitivity * 100).toFixed(0)} %<br>LF/HF: ${fmt(a208.hrvAnnotated.lfHf, 2)}</p></div>
  </div>
  <p class="note center">La frecuencia cardiaca sale de los latidos y también del pico del espectro; la variabilidad (HRV) compara la energía en dos bandas del espectro de los intervalos entre latidos.</p>`);

add("", `
  <h2>Conclusiones</h2>
  <ul class="big">
    <li><b class="c-gold">Señal periódica → serie de Fourier.</b> La onda cuadrada y el ECG se arman sumando senos y cosenos.</li>
    <li><b class="c-cyan">Señal no periódica → transformada.</b> Un latido aislado tiene un espectro continuo ${m("F(\\omega)")}.</li>
    <li><b class="c-green">Comprobado con la clase.</b> La app reproduce los valores de los ejercicios del curso.</li>
    <li><b class="c-signal">Aplicación real.</b> En frecuencia el ruido queda separado: se apaga y la señal del corazón se recupera.</li>
  </ul>`);

add("credits", `
  <h2>Créditos</h2>
  <ul>
    <li>Datos: Goldberger et al., <i>PhysioBank, PhysioToolkit, and PhysioNet</i>, Circulation 101(23), 2000 · Moody &amp; Mark, MIT-BIH Arrhythmia Database.</li>
    <li>Modelo 3D del corazón: NIH 3D, entrada 3DPX-022787 (dominio público, CC0).</li>
    <li>Software: Three.js, KaTeX, Vite. FFT, filtros y análisis programados por el equipo.</li>
    <li>Teoría: apuntes del curso Análisis de Fourier, Prof. Ricardo De Armas Costa.</li>
  </ul>
  <p class="thanks">Gracias</p>`);

// ---------- documento ----------
const css = `
:root { --bg:#07090f; --panel:#101420; --text:#e6e9f2; --muted:#8b93a7; --accent:#ff4d6d; }
* { box-sizing:border-box; }
html,body { margin:0; background:#000; color:var(--text); font-family:"Segoe UI",system-ui,sans-serif; }
.slide { width:1920px; height:1080px; padding:80px 110px; position:relative; overflow:hidden;
  background: radial-gradient(1200px 700px at 85% 10%, rgba(255,77,109,0.10), transparent 60%),
              radial-gradient(900px 600px at 0% 100%, rgba(77,195,255,0.08), transparent 60%), var(--bg); }
.slide::after { content:""; position:absolute; left:110px; right:110px; bottom:48px; height:2px;
  background:linear-gradient(90deg, var(--accent), transparent 70%); opacity:.5; }
h1 { font-size:132px; margin:10px 0 0; letter-spacing:-2px; line-height:1.05; }
h2 { font-size:64px; margin:0 0 44px; letter-spacing:-.5px; }
h2 .katex { font-size:1em; }
.kicker, .tag { font-size:26px; text-transform:uppercase; letter-spacing:.12em; color:var(--accent); margin-bottom:18px; }
.tag-cyan { color:#4dc3ff; } .tag-green { color:#7bd88f; }
.lead { font-size:46px; color:#c9d1e3; margin:22px 0 0; }
.who { position:absolute; bottom:90px; left:110px; font-size:28px; color:var(--muted); margin:0; }
.title .deco { position:absolute; left:0; right:0; bottom:180px; opacity:.85; }
.title .deco svg { width:100%; height:auto; }
.cols { font-size:30px; display:grid; grid-template-columns: 1fr 1fr; gap:70px; align-items:start; }
.stack { display:flex; flex-direction:column; gap:14px; }
.plot { width:100%; height:auto; display:block; background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.06); border-radius:16px; }
.plot .tick { font-size:20px; fill:#8b93a7; } .plot .axis { font-size:22px; fill:#c9d1e3; }
.math p, .cols p { font-size:30px; line-height:1.45; margin:0 0 10px; }
.q { color:#ffd166 !important; text-transform:uppercase; letter-spacing:.08em; font-size:22px !important; margin:22px 0 4px !important; font-weight:600; }
.math .q:first-child { margin-top:0 !important; }
.katex { font-size:1.12em; text-transform:none; letter-spacing:0; } .katex-display { margin:8px 0 14px; text-align:left; } .katex-display > .katex { text-align:left; }
ul { font-size:32px; line-height:1.55; padding-left:34px; margin:10px 0; } ul.big { font-size:40px; line-height:1.6; } ul.big li { margin-bottom:18px; }
.note { color:var(--muted) !important; font-size:26px !important; } .center { text-align:center; margin-top:40px !important; }
.legend { font-size:24px !important; margin-top:12px !important; } .legend span { margin-right:26px; }
table.grid { border-collapse:collapse; width:100%; font-size:34px; }
table.grid th { text-align:left; color:#ffd166; font-weight:600; font-size:26px; text-transform:uppercase; letter-spacing:.06em; padding:14px 18px; border-bottom:2px solid rgba(255,209,102,.4); }
table.grid td { padding:20px 18px; border-bottom:1px solid rgba(255,255,255,.08); }
table.num td { font-family:"Cascadia Mono",Consolas,monospace; font-size:36px; }
.kpi { font-size:64px !important; font-weight:700; margin-top:10px !important; }
.cards { display:grid; grid-template-columns:1fr 1fr; gap:60px; margin-top:20px; }
.card { background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.08); border-radius:24px; padding:44px 50px; }
.card .k { font-size:30px; color:var(--muted); } .card .v { font-size:150px; font-weight:700; line-height:1.1; } .card .v small { font-size:44px; color:var(--muted); font-weight:500; }
.card p { font-size:32px; line-height:1.5; margin:10px 0 0; }
.credits ul { font-size:30px; color:#c9d1e3; } .thanks { font-size:96px; font-weight:700; margin-top:70px; color:var(--accent); }
.c-cyan { color:#4dc3ff; } .c-violet { color:#b392f0; } .c-gold { color:#ffd166; } .c-green { color:#7bd88f; } .c-signal { color:#ff5a73; }
.num-badge { position:absolute; right:110px; bottom:64px; font-size:22px; color:#4a5370; }
@media screen {
  body { overflow:hidden; height:100vh; }
  .slide { position:absolute; top:50%; left:50%; transform-origin:center; display:none; }
  .slide.active { display:block; }
}
@media print {
  @page { size:1920px 1080px; margin:0; }
  .slide { page-break-after:always; break-after:page; transform:none !important; position:relative !important; display:block !important; top:auto; left:auto; }
}`;

const numbered = slides.map((s, i) => s.replace("</section>", `<div class="num-badge">${i + 1} / ${slides.length}</div></section>`));
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Del latido al espectro · Diapositivas</title>
<link rel="stylesheet" href="katex/katex.min.css"><style>${css}</style></head>
<body>
${numbered.join("\n")}
<script>
// Pantalla completa: F11. Avanzar: flecha derecha, espacio o clic. Retroceder: flecha izquierda.
const s = [...document.querySelectorAll('.slide')];
let i = Math.max(0, Math.min(s.length - 1, (parseInt(location.hash.slice(1)) || 1) - 1));
function fit() { const k = Math.min(innerWidth / 1920, innerHeight / 1080); s.forEach(e => e.style.transform = 'translate(-50%,-50%) scale(' + k + ')'); }
function show(n) { i = Math.max(0, Math.min(s.length - 1, n)); s.forEach((e, j) => e.classList.toggle('active', j === i)); history.replaceState(null, '', '#' + (i + 1)); }
addEventListener('resize', fit);
addEventListener('keydown', e => { if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) show(i + 1); if (['ArrowLeft', 'PageUp'].includes(e.key)) show(i - 1); if (e.key === 'Home') show(0); if (e.key === 'End') show(s.length - 1); });
addEventListener('click', e => show(e.clientX < innerWidth / 3 ? i - 1 : i + 1));
fit(); show(i);
</script>
</body></html>`;

// KaTeX local junto al HTML
const kSrc = path.join(WEB, "node_modules/katex/dist");
fs.mkdirSync(path.join(HERE, "katex/fonts"), { recursive: true });
fs.copyFileSync(path.join(kSrc, "katex.min.css"), path.join(HERE, "katex/katex.min.css"));
for (const f of fs.readdirSync(path.join(kSrc, "fonts"))) if (f.endsWith(".woff2")) fs.copyFileSync(path.join(kSrc, "fonts", f), path.join(HERE, "katex/fonts", f));
const htmlPath = path.join(HERE, "diapositivas.html");
fs.writeFileSync(htmlPath, html);
console.log(`HTML: ${htmlPath} (${slides.length} diapositivas)`);
console.log(`SNR ${snrAntes.toFixed(1)} -> ${snrDespues.toFixed(1)} dB; tabla`, tabla.map((r) => r.app.toFixed(5)).join(" / "));

// PDF con Chrome sin cabecera
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (chrome) {
  const pdfPath = path.join(HERE, "diapositivas.pdf");
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=4000", `--print-to-pdf=${pdfPath}`, `file:///${htmlPath.replace(/\\/g, "/")}`], { stdio: "ignore" });
  console.log(`PDF: ${pdfPath}`);
}
