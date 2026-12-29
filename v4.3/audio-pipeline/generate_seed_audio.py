# -*- coding: utf-8 -*-
"""
Batch generator for Volcengine Ark Seed-Audio 1.5 (doubao-seed-audio-1-5-261128).
Auto-loads .env in this directory (never committed, never printed).

Usage:
  python generate_seed_audio.py --mode pilot --only anchor_t
  python generate_seed_audio.py --mode pilot --workers 2
  python generate_seed_audio.py --mode audition --workers 2
  python generate_seed_audio.py --mode voices --anchors anchors_map.json --workers 2
  python generate_seed_audio.py --mode sfx --workers 2
"""
import argparse
import base64
import concurrent.futures
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent


def load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


load_dotenv(BASE / ".env")

DEFAULT_API_URL = os.environ.get("ARK_API_BASE", "https://ark.cn-beijing.volces.com/api/v3/contents/generations")
DEFAULT_MODEL = os.environ.get("ARK_AUDIO_MODEL", "doubao-seed-audio-1-5-261128")

BGM_PROLOGUE_PROMPT = (
    "纯器乐背景音乐，无人声对白，无歌唱，无鼓点打击乐。[0s:75s] "
    "19世纪末里斯本八月傍晚阁楼室内乐，绿灯罩下的静谧微凉氛围，克制优雅而略带悬念。"
    "编制仅限：温润毡锤钢琴稀疏的单音与长呼吸留白、弱音大提琴低音区轻缓长弓与极轻拨弦、偶尔一声柔和尼龙弦古典吉他泛音。"
    "为中文对白留出宽阔中高频人声空间，高频圆润柔降无刺耳声，无浑浊超低频嗡鸣，无电子合成音，"
    "近场木质房间温暖原声质感，整体约62 BPM，起落自然平缓，尾音柔和收束。"
)


def detect_audio_ext(raw_bytes: bytes, fallback: str = ".mp3") -> str:
    if len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE":
        return ".wav"
    if len(raw_bytes) >= 4 and raw_bytes[:4] == b"OggS":
        return ".ogg"
    if len(raw_bytes) >= 4 and raw_bytes[:4] == b"fLaC":
        return ".flac"
    if len(raw_bytes) >= 3 and raw_bytes[:3] == b"ID3":
        return ".mp3"
    if len(raw_bytes) >= 2 and raw_bytes[0] == 0xFF and (raw_bytes[1] & 0xE0) == 0xE0:
        return ".mp3"
    if len(raw_bytes) >= 12 and raw_bytes[4:8] == b"ftyp":
        return ".m4a"
    return fallback


def encode_local_audio_data_uri(path: Path) -> str:
    raw = path.read_bytes()
    ext = detect_audio_ext(raw, path.suffix.lower())
    mime = {
        ".wav": "audio/wav",
        ".mp3": "audio/mp3",
        ".ogg": "audio/ogg",
        ".flac": "audio/flac",
        ".m4a": "audio/mp4",
    }.get(ext, mimetypes.guess_type(str(path))[0] or "audio/mp3")
    return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"


def resolve_ref_url(ref: str) -> str:
    if not ref:
        return ""
    if ref.startswith(("http://", "https://", "data:", "speaker://", "file://")):
        return ref
    p = Path(ref)
    if p.exists():
        return encode_local_audio_data_uri(p)
    raise FileNotFoundError(f"Reference audio not found: {ref}")


def post_json(url: str, payload: dict, api_key: str, retries: int = 4) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    for attempt in range(retries):
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                wait = 2 ** (attempt + 1)
                print(f"  [retry {attempt+1}] HTTP {e.code}, waiting {wait}s...", file=sys.stderr)
                time.sleep(wait)
                continue
            raise RuntimeError(f"HTTP {e.code}: {body[:1000]}")


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "SeedAudioPipeline/1.0"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def save_bytes_with_detected_ext(raw_bytes: bytes, out_stem: Path) -> Path:
    ext = detect_audio_ext(raw_bytes, ".mp3")
    out_path = out_stem.with_suffix(ext)
    out_path.write_bytes(raw_bytes)
    return out_path


def find_existing_audio(out_stem: Path):
    for ext in (".mp3", ".wav", ".ogg", ".m4a", ".flac"):
        p = out_stem.with_suffix(ext)
        if p.exists() and p.stat().st_size > 256:
            return p
    return None


def extract_and_save_audio(resp: dict, out_stem: Path, out_srt: Path = None):
    raw_bytes = None
    srt_text = None

    content = resp.get("content")
    # Shape 1: Ark official {"content": {"audios": [{"url": ..., "content_base64": ...}], "subtitles": ...}}
    if isinstance(content, dict):
        audios = content.get("audios") or []
        if isinstance(audios, list):
            for au in audios:
                if not isinstance(au, dict):
                    continue
                b64 = au.get("content_base64") or au.get("data") or au.get("b64_json") or ""
                url = au.get("url") or ""
                if b64:
                    raw_bytes = base64.b64decode(b64.split(",", 1)[1] if b64.startswith("data:") else b64)
                    break
                if url:
                    raw_bytes = base64.b64decode(url.split(",", 1)[1]) if url.startswith("data:") else fetch_bytes(url)
                    break
        # Check direct audio keys inside content dict
        if raw_bytes is None:
            for k in ("audio_url", "audio", "url"):
                v = content.get(k)
                if isinstance(v, dict):
                    u = v.get("url") or ""
                    b = v.get("data") or v.get("content_base64") or ""
                    if b:
                        raw_bytes = base64.b64decode(b.split(",", 1)[1] if b.startswith("data:") else b)
                        break
                    if u:
                        raw_bytes = base64.b64decode(u.split(",", 1)[1]) if u.startswith("data:") else fetch_bytes(u)
                        break
                elif isinstance(v, str) and v:
                    raw_bytes = base64.b64decode(v.split(",", 1)[1]) if v.startswith("data:") else fetch_bytes(v)
                    break
        # Subtitles inside content dict
        subs = content.get("subtitles") or content.get("subtitle")
        if isinstance(subs, str) and subs:
            srt_text = subs
        elif isinstance(subs, dict) and subs.get("url"):
            srt_text = fetch_bytes(subs["url"]).decode("utf-8", errors="ignore")
        elif isinstance(subs, list) and subs:
            if isinstance(subs[0], dict) and subs[0].get("text"):
                srt_text = subs[0]["text"]
            elif isinstance(subs[0], dict) and subs[0].get("url"):
                srt_text = fetch_bytes(subs[0]["url"]).decode("utf-8", errors="ignore")

    # Shape 2: list of blocks (resp["content"] / resp["data"] / resp["output"])
    if raw_bytes is None:
        items = content if isinstance(content, list) else (resp.get("data") or resp.get("output") or [])
        if isinstance(items, dict):
            items = [items]
        for item in items:
            if not isinstance(item, dict):
                continue
            itype = item.get("type", "")
            if itype in ("audio", "audio_url") or "audio_url" in item or "audio" in item or "url" in item:
                au = item.get("audio_url") or item.get("audio") or {}
                url = au.get("url") if isinstance(au, dict) else (au if isinstance(au, str) else item.get("url", ""))
                b64 = item.get("data") or item.get("content_base64") or (au.get("data") if isinstance(au, dict) else "")
                if b64:
                    raw_bytes = base64.b64decode(b64.split(",", 1)[1] if b64.startswith("data:") else b64)
                    break
                if url:
                    raw_bytes = base64.b64decode(url.split(",", 1)[1]) if url.startswith("data:") else fetch_bytes(url)
                    break
            if out_srt and srt_text is None and ("subtitle" in itype or itype == "subtitles.srt") and item.get("text"):
                srt_text = item["text"]

    # Shape 3: top-level subtitles
    if srt_text is None and resp.get("subtitles"):
        sub = resp["subtitles"]
        if isinstance(sub, str):
            srt_text = sub
        elif isinstance(sub, dict) and sub.get("url"):
            srt_text = fetch_bytes(sub["url"]).decode("utf-8", errors="ignore")

    # Always write sanitized metadata summary alongside audio (no URLs/keys leaked)
    meta = {
        "id": resp.get("id"),
        "model": resp.get("model"),
        "status": resp.get("status"),
        "usage": resp.get("usage"),
        "top_keys": sorted(resp.keys()),
        "content_type": type(content).__name__,
        "content_keys": sorted(content.keys()) if isinstance(content, dict) else None,
        "has_srt": bool(srt_text),
    }

    if raw_bytes is None:
        raw_path = out_stem.with_suffix(".response.json")
        raw_path.write_text(json.dumps(resp, ensure_ascii=False, indent=2), encoding="utf-8")
        raise RuntimeError(f"Could not locate audio bytes in response; saved raw JSON to {raw_path}")

    out_path = save_bytes_with_detected_ext(raw_bytes, out_stem)
    meta["saved_file"] = out_path.name
    meta["size_bytes"] = len(raw_bytes)
    out_stem.with_suffix(".meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    if out_srt and srt_text:
        out_srt.write_text(srt_text, encoding="utf-8")
    return out_path, meta


def build_jobs(args):
    jobs = []
    out_root = BASE / "outputs" / args.mode
    out_root.mkdir(parents=True, exist_ok=True)
    casting = json.loads((BASE / "voice_casting.json").read_text(encoding="utf-8"))
    cast_map = {c["roleCode"]: c for c in casting}
    manifest = json.loads((BASE / "voice_script_manifest.json").read_text(encoding="utf-8"))
    sfx_list = json.loads((BASE / "sfx_manifest.json").read_text(encoding="utf-8"))
    sfx_map = {s["id"]: s for s in sfx_list}

    if args.mode == "pilot":
        for rc in ("t", "v", "d", "j", "a"):
            role = cast_map[rc]
            payload = {
                "model": args.model,
                "content": [{"type": "text", "text": role["anchorPrompt"]}],
                "audio_config": {"speech_rate": role["baselineSpeechRate"]},
                "watermark": False,
                "include": ["subtitles.srt"],
            }
            jobs.append({"id": f"anchor_{rc}", "stem": out_root / f"anchor_{rc}", "srt": out_root / f"anchor_{rc}.srt", "payload": payload, "depends_on": None})

        # Clone test: clip #13 (Teodoro real game line) referencing anchor_t
        c13 = next(r for r in manifest if r["clipId"] == 13)
        payload_c13 = {
            "model": args.model,
            "content": [{"type": "text", "text": c13["arkPrompt"]}],
            "audio_config": {"speech_rate": c13["arkSpeechRate"]},
            "watermark": False,
            "include": ["subtitles.srt"],
        }
        jobs.append({
            "id": "clone_t_clip13",
            "stem": out_root / "clone_t_clip13",
            "srt": out_root / "clone_t_clip13.srt",
            "payload": payload_c13,
            "ref_stem": out_root / "anchor_t",
            "depends_on": "anchor_t",
        })

        for sid in ("bell_tap", "page_01"):
            s = sfx_map[sid]
            payload = {
                "model": args.model,
                "content": [{"type": "text", "text": s["arkPrompt"]}],
                "watermark": False,
            }
            jobs.append({"id": f"sfx_{sid}", "stem": out_root / f"sfx_{sid}", "srt": None, "payload": payload, "depends_on": None})

        payload_bgm = {
            "model": args.model,
            "content": [{"type": "text", "text": BGM_PROLOGUE_PROMPT}],
            "watermark": False,
        }
        jobs.append({"id": "bgm_01_prologue", "stem": out_root / "bgm_01_prologue", "srt": None, "payload": payload_bgm, "depends_on": None})

    elif args.mode == "audition":
        for role in casting:
            payload = {
                "model": args.model,
                "content": [{"type": "text", "text": role["anchorPrompt"]}],
                "audio_config": {"speech_rate": role["baselineSpeechRate"]},
                "watermark": False,
                "include": ["subtitles.srt"],
            }
            jobs.append({"id": f"anchor_{role['roleCode']}", "stem": out_root / f"anchor_{role['roleCode']}", "srt": out_root / f"anchor_{role['roleCode']}.srt", "payload": payload, "depends_on": None})

    elif args.mode == "voices":
        anchors = json.loads(Path(args.anchors).read_text(encoding="utf-8")) if args.anchors else {}
        for row in manifest:
            content = [{"type": "text", "text": row["arkPrompt"]}]
            anchor_ref = anchors.get(row["roleCode"], "")
            if anchor_ref:
                content.append({"type": "audio_url", "audio_url": {"url": resolve_ref_url(anchor_ref)}, "role": "reference_audio"})
            payload = {
                "model": args.model,
                "content": content,
                "audio_config": {"speech_rate": row["arkSpeechRate"]},
                "watermark": False,
                "include": ["subtitles.srt"],
            }
            jobs.append({"id": str(row["clipId"]), "stem": out_root / str(row["clipId"]), "srt": out_root / f"{row['clipId']}.srt", "payload": payload, "depends_on": None})

    elif args.mode == "sfx":
        for s in sfx_list:
            payload = {
                "model": args.model,
                "content": [{"type": "text", "text": s["arkPrompt"]}],
                "watermark": False,
            }
            jobs.append({"id": s["id"], "stem": out_root / s["id"], "srt": None, "payload": payload, "depends_on": None})

    return jobs


def execute_job(job: dict, api_url: str, api_key: str):
    existing = find_existing_audio(job["stem"])
    if existing:
        return job["id"], "skipped", {"saved_file": existing.name, "size_bytes": existing.stat().st_size}
    payload = json.loads(json.dumps(job["payload"]))
    if job.get("ref_stem"):
        ref_file = find_existing_audio(job["ref_stem"])
        if not ref_file:
            raise RuntimeError(f"Dependency reference audio missing for {job['id']}: {job['ref_stem']}")
        payload["content"].append({
            "type": "audio_url",
            "role": "reference_audio",
            "audio_url": {"url": encode_local_audio_data_uri(ref_file)},
        })
    resp = post_json(api_url, payload, api_key)
    out_path, meta = extract_and_save_audio(resp, job["stem"], job["srt"])
    return job["id"], "ok", meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["pilot", "audition", "voices", "sfx"], required=True)
    ap.add_argument("--api-url", default=DEFAULT_API_URL)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--api-key", default=os.environ.get("ARK_API_KEY", ""))
    ap.add_argument("--anchors", default="", help="JSON mapping roleCode -> anchor URL/local path/speaker://")
    ap.add_argument("--only", default="", help="Comma-separated job IDs to run")
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    jobs = build_jobs(args)
    if args.only:
        wanted = {x.strip() for x in args.only.split(",") if x.strip()}
        jobs = [j for j in jobs if j["id"] in wanted]
    if args.limit > 0:
        jobs = jobs[:args.limit]
    print(f"Prepared {len(jobs)} jobs for mode={args.mode} (model={args.model}, api={args.api_url})")

    if args.dry_run:
        for j in jobs[:3]:
            print(f"--- DRY RUN [{j['id']}] ---")
            print(json.dumps(j["payload"], ensure_ascii=False, indent=2))
        print("DRY RUN OK.")
        return

    if not args.api_key:
        raise SystemExit("Missing ARK_API_KEY (set in .env or env var).")

    # Split independent jobs vs dependent jobs (e.g., clone_t_clip13 waits for anchor_t)
    dep_ids = {j["id"] for j in jobs if j.get("depends_on")}
    phase1 = [j for j in jobs if j["id"] not in dep_ids]
    phase2 = [j for j in jobs if j["id"] in dep_ids]

    done = failed = skipped = 0
    for phase_name, phase_jobs in (("phase1", phase1), ("phase2", phase2)):
        if not phase_jobs:
            continue
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
            futs = {ex.submit(execute_job, j, args.api_url, args.api_key): j["id"] for j in phase_jobs}
            for fut in concurrent.futures.as_completed(futs):
                jid = futs[fut]
                try:
                    _, status, meta = fut.result()
                    if status == "skipped":
                        skipped += 1
                        print(f"  [SKIP] {jid} -> {meta['saved_file']} ({meta['size_bytes']} B)")
                    else:
                        done += 1
                        print(f"  [OK] {jid} -> {meta['saved_file']} ({meta['size_bytes']} B, srt={meta['has_srt']}, keys={meta['content_keys']})")
                except Exception as e:
                    failed += 1
                    print(f"  [FAIL] {jid}: {e}", file=sys.stderr)
    print(f"Finished: ok={done}, skipped={skipped}, failed={failed}")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
