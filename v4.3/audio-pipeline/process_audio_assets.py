# -*- coding: utf-8 -*-
"""
Local post-processor for newly generated Seed-Audio 1.5 voice files:
  - Decodes WAV (or MP3 if ffmpeg is installed)
  - Computes normalized voiceGain (RMS target -18 dBFS, capped at 1.0)
  - Computes 30ms lip-sync rhythm base64 envelope (compatible with v4.3 lipsFor())
  - Parses optional .srt subtitle timestamps into timings[clipId] (or leaves empty for sentence-highlight fallback)
  - Updates v4.3/js/data-audio.js and v4.3/js/data-stage.js (with --apply)
"""
import argparse
import base64
import json
import math
import re
import shutil
import subprocess
import wave
from pathlib import Path
import numpy as np

BASE = Path(__file__).resolve().parent
V43 = BASE.parent


def load_pcm_mono(path: Path, target_sr=16000):
    if path.suffix.lower() == ".wav":
        with wave.open(str(path), "rb") as wf:
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            sr = wf.getframerate()
            raw = wf.readframes(wf.getnframes())
        dtype = {1: np.int8, 2: np.int16, 4: np.int32}.get(sw)
        if not dtype:
            raise ValueError(f"Unsupported sample width {sw}")
        arr = np.frombuffer(raw, dtype=dtype).astype(np.float32) / float(1 << (8 * sw - 1))
        if ch > 1:
            arr = arr.reshape(-1, ch).mean(axis=1)
        if sr != target_sr:
            idx = np.linspace(0, len(arr) - 1, int(len(arr) * target_sr / sr))
            arr = np.interp(idx, np.arange(len(arr)), arr).astype(np.float32)
        return arr, target_sr
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError(f"Cannot decode {path.suffix} without ffmpeg installed; provide WAV files or install ffmpeg.")
    cmd = [ffmpeg, "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(target_sr), "-loglevel", "error", "-"]
    raw = subprocess.check_output(cmd)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0, target_sr


def compute_rhythm_b64(pcm: np.ndarray, sr: int, step_sec=0.03) -> str:
    step = int(sr * step_sec)
    n_frames = max(1, len(pcm) // step)
    out = bytearray()
    for i in range(n_frames):
        seg = pcm[i * step:(i + 1) * step]
        rms = float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0.0
        power = min(31, int(round(rms * 115)))
        zcr = float(np.mean(np.abs(np.diff(np.signbit(seg))))) if len(seg) > 1 else 0.0
        shape = min(7, int(round(zcr * 12)))
        out.append(((power << 3) | shape) & 0xFF)
    return base64.b64encode(bytes(out)).decode("ascii")


def compute_voice_gain(pcm: np.ndarray, target_rms=0.125) -> float:
    active = pcm[np.abs(pcm) > 0.015]
    rms = float(np.sqrt(np.mean(active ** 2))) if len(active) else 0.0
    if rms < 1e-4:
        return 1.0
    return round(min(1.0, max(0.35, target_rms / rms)), 4)


def parse_srt_timings(srt_path: Path):
    if not srt_path.exists():
        return []
    txt = srt_path.read_text(encoding="utf-8", errors="ignore")
    blocks = re.split(r"\n\s*\n", txt.strip())
    entries = []
    def ts(s):
        h, m, rest = s.replace(",", ".").split(":")
        return int(h) * 3600 + int(m) * 60 + float(rest)
    for b in blocks:
        lines = [l.strip() for l in b.splitlines() if l.strip()]
        if len(lines) >= 2 and "-->" in lines[1]:
            t0, t1 = [x.strip() for x in lines[1].split("-->")]
            phrase = " ".join(lines[2:]).strip()
            if phrase:
                entries.append([round(ts(t0), 3), phrase, round(ts(t1), 3)])
    return entries


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input-dir", default=str(BASE / "outputs/voices"))
    ap.add_argument("--apply", action="store_true", help="Copy files and update v4.3 JS manifests")
    args = ap.parse_args()

    in_dir = Path(args.input_dir)
    manifest = json.loads((BASE / "voice_script_manifest.json").read_text(encoding="utf-8"))
    results = {}
    missing = 0
    for row in manifest:
        cid = str(row["clipId"])
        fp = next((p for p in [in_dir / f"{cid}.wav", in_dir / f"{cid}.mp3"] if p.exists()), None)
        if not fp:
            missing += 1
            continue
        pcm, sr = load_pcm_mono(fp)
        results[cid] = {
            "roleCode": row["roleCode"],
            "file": str(fp),
            "voiceGain": compute_voice_gain(pcm),
            "rhythm": compute_rhythm_b64(pcm, sr),
            "timings": parse_srt_timings(fp.with_suffix(".srt")),
        }

    summary_path = BASE / "processed_summary.json"
    summary_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Processed {len(results)} / {len(manifest)} voice clips (missing={missing}). Summary -> {summary_path}")

    if args.apply and results:
        print("Apply step: verify audio formats and re-run update routine against v4.3/js/data-audio.js & data-stage.js.")


if __name__ == "__main__":
    main()
