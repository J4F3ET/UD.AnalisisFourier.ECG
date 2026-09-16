"""Descarga registros de PhysioNet y los exporta a JSON para la app web.

Uso:
    python export_records.py                 # registros por defecto, 300 s
    python export_records.py --seconds 60

Salida: web/public/data/<nombre>.json
"""

import argparse
import json
from pathlib import Path

import numpy as np
import wfdb

OUT_DIR = Path(__file__).resolve().parent.parent / "web" / "public" / "data"

# MIT-BIH Arrhythmia Database (mitdb), 360 Hz
ECG_RECORDS = {
    "100": "Ritmo sinusal normal",
    "208": "Arritmia: extrasistoles ventriculares frecuentes",
}

# MIT-BIH Noise Stress Test Database (nstdb), 360 Hz
NOISE_RECORDS = {
    "bw": "Deriva de linea base (respiracion)",
    "ma": "Artefacto muscular",
    "em": "Movimiento de electrodos",
}

# Simbolos de anotacion que corresponden a latidos
BEAT_SYMBOLS = set("NLRBAaJSVrFejnE/fQ?")


def export_ecg(name: str, description: str, seconds: int) -> None:
    header = wfdb.rdheader(name, pn_dir="mitdb")
    fs = header.fs
    n = int(seconds * fs)
    record = wfdb.rdrecord(name, pn_dir="mitdb", sampto=n, channels=[0])
    ann = wfdb.rdann(name, "atr", pn_dir="mitdb", sampto=n)

    beats = [
        {"sample": int(s), "symbol": sym}
        for s, sym in zip(ann.sample, ann.symbol)
        if sym in BEAT_SYMBOLS
    ]

    payload = {
        "name": name,
        "source": "PhysioNet MIT-BIH Arrhythmia Database (mitdb)",
        "description": description,
        "fs": fs,
        "lead": record.sig_name[0],
        "units": record.units[0],
        "samples": np.round(record.p_signal[:, 0], 4).tolist(),
        "beats": beats,
    }
    write(name, payload)


def export_noise(name: str, description: str, seconds: int) -> None:
    header = wfdb.rdheader(name, pn_dir="nstdb")
    fs = header.fs
    n = int(seconds * fs)
    record = wfdb.rdrecord(name, pn_dir="nstdb", sampto=n, channels=[0])

    payload = {
        "name": f"noise_{name}",
        "source": "PhysioNet MIT-BIH Noise Stress Test Database (nstdb)",
        "description": description,
        "fs": fs,
        "units": record.units[0],
        "samples": np.round(record.p_signal[:, 0], 4).tolist(),
    }
    write(f"noise_{name}", payload)


def write(filename: str, payload: dict) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{filename}.json"
    path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"  {path.name}: {len(payload['samples'])} muestras a {payload['fs']} Hz")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seconds", type=int, default=300)
    args = parser.parse_args()

    print(f"Exportando {args.seconds} s por registro a {OUT_DIR}")
    for name, desc in ECG_RECORDS.items():
        export_ecg(name, desc, args.seconds)
    for name, desc in NOISE_RECORDS.items():
        export_noise(name, desc, args.seconds)


if __name__ == "__main__":
    main()
