"""Validacion cruzada de la implementacion DSP en JS contra scipy (Fase 5, F2-10).

Ejecucion: .venv/Scripts/python data/validate_dsp.py
Lee data/results/js_results.json (generado por node web/scripts/export_results.mjs)
y los registros en web/public/data/. Compara HRV (periodograma), SNR y frecuencia
cardiaca con una implementacion independiente en scipy, e imprime una tabla con
los resultados en data/results/validation_table.md.
"""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, iirnotch, filtfilt, periodogram, sosfiltfilt, welch, windows

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "web" / "public" / "data"
RESULTS_DIR = REPO_ROOT / "data" / "results"
JS_RESULTS_PATH = RESULTS_DIR / "js_results.json"

RECORD_NAMES = ["100", "208"]
NOISE_NAMES = ["bw", "ma", "em"]
EDGE_MARGIN = 360


def next_power_of_two(n):
    p = 1
    while p < n:
        p <<= 1
    return p


def load_samples(name):
    with open(DATA_DIR / f"{name}.json", "r", encoding="utf-8") as f:
        return json.load(f)


def mix_signal(ecg, noises, gains, fs):
    length = len(ecg)
    for name in NOISE_NAMES:
        if gains.get(name, 0) != 0:
            length = min(length, len(noises[name]))
    out = np.array(ecg[:length], dtype=np.float64)
    for name in NOISE_NAMES:
        g = gains.get(name, 0)
        if g != 0:
            out = out + g * np.asarray(noises[name][:length], dtype=np.float64)
    g_pl = gains.get("powerline", 0)
    if g_pl != 0:
        i = np.arange(length)
        out = out + g_pl * np.sin(2 * np.pi * 60 * i / fs)
    return out


def apply_filters(x, fs, notch=False, highpass=False, lowpass=False):
    y = np.asarray(x, dtype=np.float64)
    if notch:
        b, a = iirnotch(60, 30, fs)
        y = filtfilt(b, a, y)
    if highpass:
        sos = butter(2, 0.5, "highpass", fs=fs, output="sos")
        y = sosfiltfilt(sos, y)
    if lowpass:
        sos = butter(4, 40, "lowpass", fs=fs, output="sos")
        y = sosfiltfilt(sos, y)
    return y


def snr_db(reference, test):
    num = np.sum(reference**2)
    den = np.sum((reference - test) ** 2)
    if den == 0:
        return float("inf")
    return 10 * np.log10(num / den)


def compute_snr_interior(ecg, noises, fs, gains, filters):
    noisy = mix_signal(ecg, noises, gains, fs)
    length = len(noisy)
    reference = apply_filters(ecg[:length], fs, **filters)
    filtered = apply_filters(noisy, fs, **filters)

    lo, hi = EDGE_MARGIN, length - EDGE_MARGIN
    ref_i = reference[lo:hi]
    noisy_i = noisy[lo:hi]
    filtered_i = filtered[lo:hi]

    before = snr_db(ref_i, noisy_i)
    after = snr_db(ref_i, filtered_i)
    return before, after


def nn_from_annotations(beats, fs):
    times = []
    intervals = []
    for i in range(1, len(beats)):
        if beats[i]["symbol"] == "N" and beats[i - 1]["symbol"] == "N":
            intervals.append((beats[i]["sample"] - beats[i - 1]["sample"]) / fs)
            times.append(beats[i]["sample"] / fs)
    return np.array(times), np.array(intervals)


def hrv_periodogram(times, intervals):
    t0, t_end = times[0], times[-1]
    n_interp = int(np.floor((t_end - t0) * 4)) + 1
    t_grid = t0 + np.arange(n_interp) / 4
    y = np.interp(t_grid, times, intervals)
    y = y - np.mean(y)

    nfft = next_power_of_two(n_interp)
    window = windows.hann(n_interp, sym=True)
    freqs, pxx = periodogram(y, fs=4, window=window, nfft=nfft, detrend=False, scaling="density")
    df = 4.0 / nfft

    lf_mask = (freqs >= 0.04) & (freqs < 0.15) & (freqs > 0)
    hf_mask = (freqs >= 0.15) & (freqs < 0.4)
    lf = pxx[lf_mask].sum() * df * 1e6
    hf = pxx[hf_mask].sum() * df * 1e6

    sdnn = np.std(intervals, ddof=1) * 1000
    diffs = np.diff(intervals)
    rmssd = np.sqrt(np.sum(diffs**2) / (len(intervals) - 1)) * 1000

    return {
        "count": len(intervals),
        "sdnn": sdnn,
        "rmssd": rmssd,
        "lf": lf,
        "hf": hf,
        "lfHf": lf / hf,
        "nInterp": n_interp,
        "nfft": nfft,
        "y": y,
    }


def welch_lfhf(y, nperseg, integration="rect"):
    freqs, pxx = welch(y, fs=4, window="hann", nperseg=nperseg, noverlap=None, detrend="constant")
    lf_mask = (freqs >= 0.04) & (freqs < 0.15)
    hf_mask = (freqs >= 0.15) & (freqs < 0.4)
    if integration == "rect":
        df = freqs[1] - freqs[0]
        lf = pxx[lf_mask].sum() * df * 1e6
        hf = pxx[hf_mask].sum() * df * 1e6
    else:
        lf = np.trapezoid(pxx[lf_mask], freqs[lf_mask]) * 1e6
        hf = np.trapezoid(pxx[hf_mask], freqs[hf_mask]) * 1e6
    return lf, hf, lf / hf


def heart_rate_reference(beats, fs):
    samples = np.array([b["sample"] for b in beats])
    diffs = np.diff(samples) / fs
    return 60 / np.median(diffs)


def rel_error(js_value, py_value):
    if js_value == 0:
        return abs(py_value - js_value)
    return abs(py_value - js_value) / abs(js_value)


def main():
    if not JS_RESULTS_PATH.exists():
        print("Ejecuta primero: node web/scripts/export_results.mjs", file=sys.stderr)
        sys.exit(2)

    with open(JS_RESULTS_PATH, "r", encoding="utf-8") as f:
        js_results = json.load(f)

    fs = js_results["fs"]
    scenarios = js_results["scenarios"]
    scenario_order = ["notch", "highpass", "lowpass", "all"]

    noises = {name: load_samples(f"noise_{name}")["samples"] for name in NOISE_NAMES}

    rows = []
    welch_sensitivity_rows = []
    py_results = {}
    all_passed = True

    for record_name in RECORD_NAMES:
        record = load_samples(record_name)
        ecg = np.array(record["samples"], dtype=np.float64)
        beats = record["beats"]
        js_record = js_results["records"][record_name]

        py_record = {}

        # --- C1: HRV periodograma (mismo metodo que hrv.js) ---
        times, intervals = nn_from_annotations(beats, fs)
        hrv_py = hrv_periodogram(times, intervals)
        js_hrv = js_record["hrvAnnotations"]

        if hrv_py["nInterp"] != js_hrv["nInterp"] or hrv_py["nfft"] != js_hrv["nfft"]:
            print(
                f"ADVERTENCIA {record_name}: nInterp/nfft no coinciden "
                f"(py {hrv_py['nInterp']}/{hrv_py['nfft']} vs js {js_hrv['nInterp']}/{js_hrv['nfft']})",
                file=sys.stderr,
            )

        for metric in ("lf", "hf", "lfHf", "sdnn", "rmssd"):
            js_v = js_hrv[metric]
            py_v = hrv_py[metric]
            err = rel_error(js_v, py_v)
            passed = err < 1e-6
            all_passed &= passed
            rows.append(
                {
                    "id": "C1",
                    "record": record_name,
                    "metric": f"HRV {metric}",
                    "js": js_v,
                    "py": py_v,
                    "diff": err,
                    "diff_fmt": f"{err:.2e}",
                    "tolerance": "< 1e-6 (rel)",
                    "passed": passed,
                }
            )

        # --- C2: LF/HF con Welch nperseg=512 ---
        n_interp = hrv_py["nInterp"]
        y = hrv_py["y"]
        nperseg_512 = min(512, n_interp)
        lf_w, hf_w, lfhf_w = welch_lfhf(y, nperseg_512, "rect")
        js_lfhf = js_hrv["lfHf"]
        pct_diff = (lfhf_w - js_lfhf) / js_lfhf * 100
        passed = abs(pct_diff) <= 15
        all_passed &= passed
        rows.append(
            {
                "id": "C2",
                "record": record_name,
                "metric": "LF/HF (Welch 512)",
                "js": js_lfhf,
                "py": lfhf_w,
                "diff": pct_diff,
                "diff_fmt": f"{pct_diff:+.1f} %",
                "tolerance": "±15 %",
                "passed": passed,
            }
        )

        # Sensibilidad de Welch (sin criterio)
        lf_w256, hf_w256, lfhf_w256 = welch_lfhf(y, min(256, n_interp), "rect")
        lf_wtz, hf_wtz, lfhf_wtz = welch_lfhf(y, nperseg_512, "trapz")
        welch_sensitivity_rows.append(
            {
                "record": record_name,
                "js": js_lfhf,
                "w512_rect": lfhf_w,
                "w512_trapz": lfhf_wtz,
                "w256_rect": lfhf_w256,
            }
        )

        # --- C3/C4: SNR interior contra filtros scipy ---
        snr_py = {}
        for scenario_name in scenario_order:
            scenario = scenarios[scenario_name]
            before_py, after_py = compute_snr_interior(
                ecg, noises, fs, scenario["gains"], scenario["filters"]
            )
            snr_py[scenario_name] = {"before": before_py, "after": after_py}

            js_snr = js_record["snr"][scenario_name]["interior"]

            diff_before = before_py - js_snr["before"]
            passed_before = abs(diff_before) <= 0.5
            all_passed &= passed_before
            rows.append(
                {
                    "id": "C3",
                    "record": record_name,
                    "metric": f"SNR antes ({scenario_name})",
                    "js": js_snr["before"],
                    "py": before_py,
                    "diff": diff_before,
                    "diff_fmt": f"{diff_before:+.2f} dB",
                    "tolerance": "±0.5 dB",
                    "passed": passed_before,
                }
            )

            diff_after = after_py - js_snr["after"]
            saturated = js_snr["after"] >= 30 and after_py >= 30
            passed_after = abs(diff_after) <= 3 or saturated
            all_passed &= passed_after
            rows.append(
                {
                    "id": "C4",
                    "record": record_name,
                    "metric": f"SNR despues ({scenario_name})",
                    "js": js_snr["after"],
                    "py": after_py,
                    "diff": diff_after,
                    "diff_fmt": f"{diff_after:+.2f} dB" + (" (saturado ≥30 dB)" if saturated else ""),
                    "tolerance": "±3 dB o ambos ≥30 dB",
                    "passed": passed_after,
                }
            )

        # --- C5: FC de referencia ---
        hr_ref = heart_rate_reference(beats, fs)
        js_hr = js_record["heartRate"]["peaks"]
        diff_hr = js_hr - hr_ref
        passed_hr = abs(diff_hr) <= 3
        all_passed &= passed_hr
        rows.append(
            {
                "id": "C5",
                "record": record_name,
                "metric": "FC (picos JS vs mediana RR)",
                "js": js_hr,
                "py": hr_ref,
                "diff": diff_hr,
                "diff_fmt": f"{diff_hr:+.2f} lpm",
                "tolerance": "±3 lpm",
                "passed": passed_hr,
            }
        )

        py_record["hrvPeriodogram"] = {k: v for k, v in hrv_py.items() if k != "y"}
        py_record["welch512Rect"] = {"lf": lf_w, "hf": hf_w, "lfHf": lfhf_w}
        py_record["welch512Trapz"] = {"lf": lf_wtz, "hf": hf_wtz, "lfHf": lfhf_wtz}
        py_record["welch256Rect"] = {"lf": lf_w256, "hf": hf_w256, "lfHf": lfhf_w256}
        py_record["snr"] = snr_py
        py_record["heartRateRef"] = hr_ref
        py_results[record_name] = py_record

    # --- Construir tabla Markdown ---
    lines = []
    lines.append("# Validacion cruzada JS vs scipy (Fase 5)")
    lines.append("")
    lines.append("| ID | Registro | Metrica | JS | scipy | Diferencia | Tolerancia | Resultado |")
    lines.append("|---|---|---|---|---|---|---|---|")
    for row in rows:
        mark = "✓" if row["passed"] else "✗"
        lines.append(
            f"| {row['id']} | {row['record']} | {row['metric']} | {row['js']:.6g} | "
            f"{row['py']:.6g} | {row['diff_fmt']} | {row['tolerance']} | {mark} |"
        )

    lines.append("")
    lines.append("## Sensibilidad de Welch")
    lines.append("")
    lines.append("| Registro | JS (periodograma) | nperseg=512 rectangular | nperseg=512 trapezoidal | nperseg=256 rectangular |")
    lines.append("|---|---|---|---|---|")
    for r in welch_sensitivity_rows:
        lines.append(
            f"| {r['record']} | {r['js']:.5g} | {r['w512_rect']:.5g} | "
            f"{r['w512_trapz']:.5g} | {r['w256_rect']:.5g} |"
        )

    lines.append("")
    lines.append("## Diferencias y causas")
    lines.append("")
    lines.append(
        "(a) Notch: filtro ideal en frecuencia frente a IIR; ambos eliminan la senoide y la SNR satura."
    )
    lines.append(
        "(b) Pasa altas: transicion coseno de 0.5-0.8 Hz frente a Butterworth de orden 2 con -3 dB en "
        "0.5 Hz, por eso JS quita mas deriva."
    )
    lines.append(
        "(c) Bordes: se excluye 1 s por lado porque ambos metodos tienen transitorios (reflejo en JS, "
        "padlen en filtfilt)."
    )
    lines.append(
        "(d) Periodograma frente a Welch: Welch promedia segmentos de 128 s y reduce la varianza; se "
        "eligio 128 s por la recomendacion de al menos 2 min para LF."
    )

    table_text = "\n".join(lines) + "\n"
    print(table_text)

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_DIR / "validation_table.md", "w", encoding="utf-8") as f:
        f.write(table_text)
    with open(RESULTS_DIR / "py_results.json", "w", encoding="utf-8") as f:
        json.dump(py_results, f, indent=2)

    sys.exit(0 if all_passed else 1)


if __name__ == "__main__":
    main()
