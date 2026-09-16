"""Genera vectores de referencia con NumPy para probar la FFT propia en JS.

Uso:
    python generate_fft_fixtures.py

Salida: web/src/dsp/fixtures/numpy_fft.json
"""

import json
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "dsp" / "fixtures" / "numpy_fft.json"


def case(name: str, signal: np.ndarray) -> dict:
    spectrum = np.fft.fft(signal)
    return {
        "name": name,
        "input": signal.tolist(),
        "re": spectrum.real.tolist(),
        "im": spectrum.imag.tolist(),
    }


def main() -> None:
    rng = np.random.default_rng(42)
    fs = 360
    t = np.arange(1024) / fs

    cases = [
        case("ruido_aleatorio_1024", rng.standard_normal(1024)),
        case("senoide_60hz_mas_1hz", np.sin(2 * np.pi * 60 * t) + 0.5 * np.sin(2 * np.pi * 1 * t)),
        case("impulso_16", np.eye(16)[3]),
    ]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"cases": cases}), encoding="utf-8")
    print(f"{len(cases)} casos escritos en {OUT}")


if __name__ == "__main__":
    main()
