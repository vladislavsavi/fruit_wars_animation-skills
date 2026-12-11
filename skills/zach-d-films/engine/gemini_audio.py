r"""Gemini TTS + Edge Neural Fallback + Kevin MacLeod Orchestral Engine for Fruit Wars.

Replaces Kokoro + sawtooth synths with studio-quality Gemini TTS voices (with batched
multi-model synthesis and Edge Neural fallback) plus warm sidechain-ducked orchestral music.

Usage:
  1) Batch-synthesize all uncached lines across ep02..ep10:
     python gemini_audio.py --batch-season <scratch_root>

  2) Re-voice & remix an existing MP4 onto locked timings (no 3D re-render needed):
     python gemini_audio.py --revoice-fit --music <track.mp3> --in-mp4 <in.mp4> --out-mp4 <out.mp4>

  3) Build a brand-new episode audio mix + captions + vo_meta.json from script.json:
     python gemini_audio.py --build-new --music <track.mp3>

  4) Render clean 2.80 s intro bumper audio with warm chord + soft frame thumps:
     python gemini_audio.py --clean-intro --music <track.mp3> --in-mp4 <intro.mp4> --out-mp4 <intro_clean.mp4>
"""
import argparse
import asyncio
import base64
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

try:
    import edge_tts
except ImportError:
    edge_tts = None

SR = 44100
ROOT = Path.cwd()
KEY_FILE = Path(r"C:\Users\vladi\.gemini\antigravity\scratch\.gemini_api_key")
LORE_FILE_CANDIDATES = [
    Path(r"C:\Users\vladi\.gemini\antigravity\scratch\animation-skills\lore\factions.json"),
    Path.home() / ".gemini" / "config" / "plugins" / "animation-skills" / "lore" / "factions.json",
]

DEFAULT_GEMINI_CAST = {
    "narrator": {
        "voice": "Charon",
        "style": "warm cinematic animated adventure storyteller, deep clear resonant narrator, engaging documentary pacing",
    },
    "crisp": {
        "voice": "Orus",
        "style": "heroic firm armored army general, resolute commanding battlefield voice",
    },
    "zest": {
        "voice": "Fenrir",
        "style": "fast excitable aggressive raider commander, sharp energetic delivery",
    },
    "bosc": {
        "voice": "Sadaltager",
        "style": "calm composed British tactical engineer commander, precise measured delivery",
    },
    "damson": {
        "voice": "Algenib",
        "style": "smooth gravelly cunning shadow mastermind, slow ominous calculating tone",
    },
    "soldier_apple": {
        "voice": "Iapetus",
        "style": "urgent brave frontline soldier calling out clearly",
    },
    "soldier_lemon": {
        "voice": "Puck",
        "style": "brash quick-tongued citrus raider scout",
    },
    "soldier_pear": {
        "voice": "Schedar",
        "style": "alert disciplined engineering scout reporting urgently",
    },
    "soldier_plum": {
        "voice": "Kore",
        "style": "cool sharp stealthy shadow scout reporting in a low confident voice",
    },
}

EDGE_CAST = {
    "narrator": {"voice": "en-US-AndrewMultilingualNeural", "rate": "+0%", "pitch": "+0Hz"},
    "crisp": {"voice": "en-US-ChristopherNeural", "rate": "-2%", "pitch": "-2Hz"},
    "zest": {"voice": "en-US-GuyNeural", "rate": "+6%", "pitch": "+2Hz"},
    "bosc": {"voice": "en-GB-ThomasNeural", "rate": "-2%", "pitch": "+0Hz"},
    "damson": {"voice": "en-GB-RyanNeural", "rate": "-4%", "pitch": "-6Hz"},
    "soldier_apple": {"voice": "en-US-RogerNeural", "rate": "+2%", "pitch": "+0Hz"},
    "soldier_lemon": {"voice": "en-US-SteffanNeural", "rate": "+6%", "pitch": "+2Hz"},
    "soldier_pear": {"voice": "en-US-EricNeural", "rate": "+0%", "pitch": "+0Hz"},
    "soldier_plum": {"voice": "en-US-BrianNeural", "rate": "-2%", "pitch": "-4Hz"},
}

DEFAULT_MIX = {
    "sampleRate": 44100,
    "channels": 2,
    "voiceGain": 1.25,
    "musicGain": 0.24,
    "ambienceGain": 0.18,
    "sfxGain": 0.35,
    "duckThreshold": 0.045,
    "duckMusic": 0.68,
    "duckAmbience": 0.65,
    "duckSfx": 0.25,
    "loudnorm": "loudnorm=I=-14:TP=-1.5:LRA=11",
    "aacBitrate": "192k",
}


def find_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    cand = os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe")
    if os.path.exists(cand):
        return cand
    pkg = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Packages"))
    if pkg.exists():
        for p in pkg.glob("Gyan.FFmpeg*/*/bin/ffmpeg.exe"):
            return str(p)
        for p in pkg.glob("Gyan.FFmpeg*/*/*/bin/ffmpeg.exe"):
            return str(p)
    return "ffmpeg"


FFMPEG = find_ffmpeg()


def load_api_key():
    for name in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        val = os.environ.get(name, "").strip()
        if val:
            return val
    if KEY_FILE.exists():
        val = KEY_FILE.read_text(encoding="utf-8").strip()
        if val:
            return val
    raise RuntimeError("Missing GEMINI_API_KEY env var or .gemini_api_key file.")


def load_lore_audio_config():
    cast = dict(DEFAULT_GEMINI_CAST)
    mix = dict(DEFAULT_MIX)
    for p in LORE_FILE_CANDIDATES:
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data.get("geminiVoiceCast"), dict):
                for k, v in data["geminiVoiceCast"].items():
                    if isinstance(v, dict):
                        cast[k] = v
            if isinstance(data.get("audioMix"), dict):
                mix.update(data["audioMix"])
            break
    return cast, mix


def lp(x, cutoff, order=2):
    b, a = signal.butter(order, min(0.98, cutoff / (SR * 0.5)), "low")
    return signal.lfilter(b, a, x, axis=0)


def hp(x, cutoff, order=2):
    b, a = signal.butter(order, max(1e-4, cutoff / (SR * 0.5)), "high")
    return signal.lfilter(b, a, x, axis=0)


def pan_stereo(mono, pan=0.0):
    p = np.clip(pan, -1.0, 1.0)
    ang = (p + 1.0) * (np.pi * 0.25)
    return np.column_stack([mono * np.cos(ang), mono * np.sin(ang)]).astype(np.float32)


def place_stereo(buf, sig, at_sec, gain=1.0, pan=0.0):
    i = int(round(at_sec * SR))
    if i >= len(buf) or i + len(sig) <= 0:
        return
    st = sig if sig.ndim == 2 else pan_stereo(sig, pan)
    start_dst = max(0, i)
    start_src = start_dst - i
    count = min(len(buf) - start_dst, len(st) - start_src)
    if count > 0:
        buf[start_dst : start_dst + count] += st[start_src : start_src + count] * gain


_MODEL_COOLDOWN_UNTIL = {}
_MODEL_EXHAUSTED = set()
_LAST_CALL_AT = {}

INTERACTIONS_MODELS = [
    "gemini-3.8-flash-tts",
    "gemini-3.8-flash-lite-tts",
    "gemini-3.1-flash-tts-preview",
]
GENERATE_CONTENT_MODELS = [
    "gemini-2.5-flash-preview-tts",
    "gemini-2.5-pro-preview-tts",
]


def _is_daily_exhausted(err_body):
    low = err_body.lower()
    return ("per day" in low) or ("limit: 0" in low) or ("daily" in low)


def postprocess_voice_array(y, sr_in, out_wav):
    if y.ndim > 1:
        y = np.mean(y, axis=1)
    if sr_in != SR:
        g = math.gcd(SR, int(sr_in))
        y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)
    nz = np.where(np.abs(y) > 0.005)[0]
    if len(nz) > 0:
        y = y[max(0, nz[0] - int(0.015 * SR)) : min(len(y), nz[-1] + int(0.045 * SR))]
    y = hp(y, 70.0, 2).astype(np.float32)
    peak = float(np.max(np.abs(y))) + 1e-6
    y = (y * (0.88 / peak)).astype(np.float32)
    fi = min(len(y) // 4, int(0.012 * SR))
    fo = min(len(y) // 4, int(0.025 * SR))
    if fi > 1:
        y[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    if fo > 1:
        y[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    sf.write(str(out_wav), y, SR)
    return y


def _decode_raw_audio_bytes(raw_bytes, mime, tmp_base):
    mime_low = str(mime).lower()
    raw_tmp = tmp_base.with_suffix(".raw_tmp.wav")
    if "l16" in mime_low or "pcm" in mime_low:
        rate = 24000
        m = re.search(r"rate=(\d+)", mime_low)
        if m:
            rate = int(m.group(1))
        arr = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        return arr, rate
    raw_tmp.write_bytes(raw_bytes)
    y, sr_in = sf.read(str(raw_tmp), dtype="float32")
    raw_tmp.unlink(missing_ok=True)
    return y, sr_in


def call_edge_tts(text, speaker, out_wav):
    if edge_tts is None:
        raise RuntimeError("edge_tts is not installed in venv")
    spec = EDGE_CAST.get(speaker) or EDGE_CAST["narrator"]
    mp3_tmp = out_wav.with_suffix(".edge_tmp.mp3")
    wav_tmp = out_wav.with_suffix(".edge_tmp.wav")

    async def _synth():
        comm = edge_tts.Communicate(text, spec["voice"], rate=spec["rate"], pitch=spec["pitch"])
        await comm.save(str(mp3_tmp))

    last_err = None
    for attempt in range(3):
        try:
            asyncio.run(_synth())
            break
        except Exception as e:
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    else:
        raise RuntimeError(f"Edge TTS failed for {speaker}: {last_err}")

    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(mp3_tmp), "-ar", str(SR), "-ac", "1", str(wav_tmp)],
        check=True,
    )
    mp3_tmp.unlink(missing_ok=True)
    y, sr_in = sf.read(str(wav_tmp), dtype="float32")
    wav_tmp.unlink(missing_ok=True)
    return postprocess_voice_array(y, sr_in, out_wav), f"edge/{spec['voice']}"


def _call_interactions_tts(api_key, model, text, voice, style, out_wav, do_trim=True):
    url = "https://generativelanguage.googleapis.com/v1beta/interactions"
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    min_gap = 6.2 if "lite" not in model else 2.2
    wait_gap = min_gap - (time.monotonic() - _LAST_CALL_AT.get(model, 0.0))
    if wait_gap > 0:
        time.sleep(wait_gap)
    delays = [4.0, 10.0]
    for attempt in range(len(delays) + 1):
        payload = {
            "model": model,
            "input": [{
                "type": "user_input",
                "content": [{
                    "type": "text",
                    "text": text,
                    "annotations": [{"type": "speech_metadata", "style": style}],
                }],
            }],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": voice}]},
        }
        _LAST_CALL_AT[model] = time.monotonic()
        req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            parts = [
                c for s in data.get("steps", []) if s.get("type") == "model_output"
                for c in s.get("content", []) if c.get("type") == "audio" and c.get("data")
            ]
            if not parts:
                raise RuntimeError(f"Empty audio response from {model}: {data.get('status')}")
            raw_bytes = base64.b64decode(parts[-1]["data"])
            mime = str(parts[-1].get("mime_type", "audio/wav"))
            y, sr_in = _decode_raw_audio_bytes(raw_bytes, mime, out_wav)
            if do_trim:
                return postprocess_voice_array(y, sr_in, out_wav), model
            if y.ndim > 1:
                y = np.mean(y, axis=1)
            if sr_in != SR:
                g = math.gcd(SR, int(sr_in))
                y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)
            sf.write(str(out_wav), y, SR)
            return y, model
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")
            if e.code == 429 and _is_daily_exhausted(body):
                _MODEL_EXHAUSTED.add(model)
                raise RuntimeError(f"EXHAUSTED:{model}:{body[:200]}")
            if e.code in (429, 500, 502, 503, 504) and attempt < len(delays):
                print(f"  [{model}] HTTP {e.code} — backing off {delays[attempt]:.0f}s...", flush=True)
                time.sleep(delays[attempt])
                continue
            if e.code == 429:
                _MODEL_COOLDOWN_UNTIL[model] = time.monotonic() + 45.0
            raise RuntimeError(f"HTTP_{e.code}:{model}:{body[:250]}")
        except Exception as e:
            if attempt < len(delays):
                print(f"  [{model}] transient error ({e}), retrying in {delays[attempt]:.0f}s...", flush=True)
                time.sleep(delays[attempt])
                continue
            raise


def _call_generate_content_tts(api_key, model, text, voice, out_wav, do_trim=True):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    min_gap = 6.5
    wait_gap = min_gap - (time.monotonic() - _LAST_CALL_AT.get(model, 0.0))
    if wait_gap > 0:
        time.sleep(wait_gap)
    delays = []
    for attempt in range(len(delays) + 1):
        payload = {
            "contents": [{"parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
            },
        }
        _LAST_CALL_AT[model] = time.monotonic()
        req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            cands = data.get("candidates", [])
            if not cands:
                raise RuntimeError(f"Empty candidates from {model}: {data}")
            inline = None
            for part in cands[0].get("content", {}).get("parts", []):
                if "inlineData" in part and part["inlineData"].get("data"):
                    inline = part["inlineData"]
                    break
            if not inline:
                raise RuntimeError(f"No inlineData audio from {model}: {cands[0]}")
            raw_bytes = base64.b64decode(inline["data"])
            mime = str(inline.get("mimeType", "audio/L16;codec=pcm;rate=24000"))
            y, sr_in = _decode_raw_audio_bytes(raw_bytes, mime, out_wav)
            if do_trim:
                return postprocess_voice_array(y, sr_in, out_wav), model
            if y.ndim > 1:
                y = np.mean(y, axis=1)
            if sr_in != SR:
                g = math.gcd(SR, int(sr_in))
                y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)
            sf.write(str(out_wav), y, SR)
            return y, model
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")
            if e.code == 429 and _is_daily_exhausted(body):
                _MODEL_EXHAUSTED.add(model)
                raise RuntimeError(f"EXHAUSTED:{model}:{body[:200]}")
            if e.code == 429:
                _MODEL_COOLDOWN_UNTIL[model] = time.monotonic() + 45.0
            raise RuntimeError(f"HTTP_{e.code}:{model}:{body[:250]}")
        except Exception as e:
            if "timed out" in str(e).lower():
                _MODEL_EXHAUSTED.add(model)
            raise


def call_gemini_tts(api_key, text, voice, style, out_wav, speaker="narrator"):
    now = time.monotonic()
    for model in INTERACTIONS_MODELS:
        if model in _MODEL_EXHAUSTED or now < _MODEL_COOLDOWN_UNTIL.get(model, 0.0):
            continue
        try:
            return _call_interactions_tts(api_key, model, text, voice, style, out_wav, do_trim=True)
        except Exception as e:
            print(f"  [{model}] unavailable ({str(e)[:120]})", flush=True)
    for model in GENERATE_CONTENT_MODELS:
        if model in _MODEL_EXHAUSTED or now < _MODEL_COOLDOWN_UNTIL.get(model, 0.0):
            continue
        try:
            prompt = f"Say cleanly in a {style} tone: {text}"
            return _call_generate_content_tts(api_key, model, prompt, voice, out_wav, do_trim=True)
        except Exception as e:
            print(f"  [{model}] unavailable ({str(e)[:120]})", flush=True)
    return call_edge_tts(text, speaker, out_wav)


def split_batched_wav(batch_wav, texts, out_paths):
    y, sr_in = sf.read(str(batch_wav), dtype="float32")
    if y.ndim > 1:
        y = np.mean(y, axis=1)
    if sr_in != SR:
        g = math.gcd(SR, int(sr_in))
        y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)

    n_items = len(texts)
    if n_items == 1:
        postprocess_voice_array(y, SR, out_paths[0])
        seg, _ = sf.read(str(out_paths[0]), dtype="float32")
        dur = len(seg) / SR
        words = max(1, len(texts[0].split()))
        ratio = dur / max(0.8, words / 2.65)
        ok = (float(np.sqrt(np.mean(seg ** 2))) > 0.02) and (0.40 <= ratio <= 2.40)
        return ok, f"single dur={dur:.2f}s ratio={ratio:.2f}"

    nz = np.where(np.abs(y) > 0.005)[0]
    if len(nz) == 0:
        return False, "batch audio completely silent"
    y = y[max(0, nz[0] - int(0.02 * SR)) : min(len(y), nz[-1] + int(0.05 * SR))]
    total_len = len(y)

    # 10 ms hop RMS envelope
    hop = int(0.010 * SR)
    n_frames = total_len // hop
    if n_frames < n_items * 15:
        return False, f"audio too short ({total_len/SR:.2f}s for {n_items} lines)"
    frames = y[: n_frames * hop].reshape(n_frames, hop)
    rms_env = np.sqrt(np.mean(frames ** 2, axis=1))
    active = rms_env[rms_env > 0.01]
    median_speech = float(np.median(active)) if len(active) > 0 else float(np.median(rms_env))
    sil_thresh = max(0.008, 0.035 * median_speech)

    # Locate candidate silence intervals relaxing minimum gap duration if needed
    cands = []
    for min_gap_sec in (0.22, 0.16, 0.12, 0.08):
        min_gap_frames = max(4, int(round(min_gap_sec / 0.010)))
        is_sil = rms_env < sil_thresh
        gaps = []
        in_gap = False
        g_start = 0
        for fi_idx, s_flag in enumerate(is_sil):
            if s_flag and not in_gap:
                in_gap = True
                g_start = fi_idx
            elif not s_flag and in_gap:
                in_gap = False
                if fi_idx - g_start >= min_gap_frames and g_start > 5 and fi_idx < n_frames - 5:
                    mid = int(((g_start + fi_idx) * 0.5) * hop)
                    gdur = (fi_idx - g_start) * 0.010
                    gaps.append((mid, gdur))
        if len(gaps) >= n_items - 1:
            cands = gaps
            break
    if len(cands) < n_items - 1:
        return False, f"only {len(cands)} silence gaps found for {n_items} lines"

    weights = [max(4.0, len(t) + 2.0 * len(t.split())) for t in texts]
    w_sum = sum(weights)
    exp_fracs = [w / w_sum for w in weights]

    # Candidate positions with indices: C[0]=0 (start), C[1..M]=gap midpoints, C[M+1]=total_len
    M = len(cands)
    pos_list = [0] + [g[0] for g in cands] + [total_len]
    gap_durs = [2.0] + [g[1] for g in cands] + [2.0]
    INF = 1e18

    # DP[i][c]: min cost to split lines 0..i ending at boundary pos_list[c]
    # i runs 0..n_items-1; boundary for end of line n_items-1 is fixed at C[M+1]
    dp = [[INF] * (M + 2) for _ in range(n_items)]
    back = [[-1] * (M + 2) for _ in range(n_items)]

    # Base case: line 0 ends at c in 1..M
    for c in range(1, M + 1):
        actual_frac = (pos_list[c] - pos_list[0]) / total_len
        if actual_frac <= 0.01:
            continue
        cost = 4.0 * (math.log((actual_frac + 1e-4) / exp_fracs[0]) ** 2) + 1.8 * max(0.0, 1.5 - gap_durs[c])
        dp[0][c] = cost
        back[0][c] = 0

    for i in range(1, n_items - 1):
        for c in range(i + 1, M + 1):
            best_v = INF
            best_p = -1
            gap_pen = 1.8 * max(0.0, 1.5 - gap_durs[c])
            for p in range(i, c):
                if dp[i - 1][p] >= INF * 0.5:
                    continue
                actual_frac = (pos_list[c] - pos_list[p]) / total_len
                if actual_frac <= 0.01:
                    continue
                cost = dp[i - 1][p] + 4.0 * (math.log((actual_frac + 1e-4) / exp_fracs[i]) ** 2) + gap_pen
                if cost < best_v:
                    best_v = cost
                    best_p = p
            dp[i][c] = best_v
            back[i][c] = best_p

    # Final line n_items-1 ends at M + 1
    best_total = INF
    last_p = -1
    for p in range(n_items - 1, M + 1):
        if dp[n_items - 2][p] >= INF * 0.5:
            continue
        actual_frac = (total_len - pos_list[p]) / total_len
        if actual_frac <= 0.01:
            continue
        cost = dp[n_items - 2][p] + 4.0 * (math.log((actual_frac + 1e-4) / exp_fracs[n_items - 1]) ** 2)
        if cost < best_total:
            best_total = cost
            last_p = p

    if last_p < 0 or best_total >= INF * 0.5:
        return False, "DP split failed to find valid alignment"

    boundaries = [total_len, pos_list[last_p]]
    cur_c = last_p
    for i in range(n_items - 2, 0, -1):
        cur_c = back[i][cur_c]
        boundaries.append(pos_list[cur_c])
    boundaries.append(0)
    boundaries.reverse()

    if len(boundaries) != n_items + 1:
        return False, "boundary count mismatch"

    # Write and strictly sanity-check every segment
    written_durs = []
    for idx in range(n_items):
        s_idx = boundaries[idx]
        e_idx = boundaries[idx + 1]
        seg_raw = y[s_idx:e_idx]
        tmp_path = out_paths[idx].with_suffix(".split_check.wav")
        seg_out = postprocess_voice_array(seg_raw, SR, tmp_path)
        seg_rms = float(np.sqrt(np.mean(seg_out ** 2))) if len(seg_out) > 0 else 0.0
        dur = len(seg_out) / SR
        words = max(1, len(texts[idx].split()))
        expected_sec = max(0.8, words / 2.65)
        ratio = dur / expected_sec
        if seg_rms <= 0.02 or not (0.40 <= ratio <= 2.40):
            tmp_path.unlink(missing_ok=True)
            return False, (
                f"line {idx+1} failed sanity check: dur={dur:.2f}s exp={expected_sec:.2f}s "
                f"ratio={ratio:.2f} rms={seg_rms:.4f}"
            )
        written_durs.append((tmp_path, out_paths[idx], dur, ratio))

    for tmp_path, dst_path, _, _ in written_durs:
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path.replace(dst_path)

    return True, f"split {n_items} lines ok (dp_cost={best_total:.2f})"


def decode_music_bed(music_path, total_sec, gain=0.24):
    cmd = [FFMPEG, "-y", "-v", "error", "-i", str(music_path), "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", str(SR), "pipe:1"]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, check=True)
    raw = np.frombuffer(proc.stdout, dtype=np.float32).reshape(-1, 2)
    # Trim leading digital silence so music enters warmly right away
    nz = np.where(np.max(np.abs(raw), axis=1) > 0.004)[0]
    if len(nz) > 0:
        raw = raw[nz[0]:]
    n_target = int(round(total_sec * SR))
    out = np.zeros((n_target, 2), dtype=np.float32)
    xfade = int(0.40 * SR)
    pos = 0
    while pos < n_target:
        take = min(len(raw), n_target - pos)
        seg = raw[:take].copy()
        if pos > 0 and take > xfade:
            seg[:xfade] *= np.linspace(0.0, 1.0, xfade, dtype=np.float32)[:, None]
        end_pos = pos + take
        if end_pos < n_target and take > xfade:
            seg[-xfade:] *= np.linspace(1.0, 0.0, xfade, dtype=np.float32)[:, None]
        out[pos:end_pos] += seg
        pos += max(1, take - (xfade if end_pos < n_target else 0))
    # Warm acoustic carve so studio strings/brass support voices without harsh hiss
    out = hp(lp(out, 9500.0, 2), 40.0, 1).astype(np.float32)
    fi = int(0.75 * SR)
    fo = min(n_target // 3, int(1.60 * SR))
    if fi > 1 and n_target > fi:
        out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    if fo > 1 and n_target > fo:
        out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return out * gain


def soft_thump(f0=72.0, dur=0.22, power=0.65):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    sig = np.sin(2 * np.pi * f0 * (1.0 + 1.4 * np.exp(-t * 28.0)) * t) * np.exp(-t * 14.0)
    return lp(sig, 380.0, 2).astype(np.float32) * power


def soft_clash(dur=0.45, power=0.45):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(77)
    ring = (
        0.55 * np.sin(2 * np.pi * 780.0 * t) * np.exp(-t * 9.0)
        + 0.35 * np.sin(2 * np.pi * 1240.0 * t) * np.exp(-t * 12.0)
        + lp(rng.standard_normal(n).astype(np.float32), 2600.0, 2) * np.exp(-t * 26.0) * 0.45
    )
    return (ring + soft_thump(68.0, dur, 0.55)[:n]).astype(np.float32) * power


def time_stretch_fit(in_wav, out_wav, target_max_sec):
    y, _ = sf.read(str(in_wav), dtype="float32")
    if y.ndim > 1:
        y = np.mean(y, axis=1)
    dur = len(y) / SR
    if dur <= target_max_sec:
        return y, dur
    ratio = float(np.clip(dur / max(0.35, target_max_sec), 1.0, 1.28))
    if ratio <= 1.01:
        return y[: int(target_max_sec * SR)], target_max_sec
    # Apply clean ffmpeg atempo without changing pitch
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(in_wav), "-af", f"atempo={ratio:.4f}", str(out_wav)],
        check=True,
    )
    yf, _ = sf.read(str(out_wav), dtype="float32")
    if yf.ndim > 1:
        yf = np.mean(yf, axis=1)
    if len(yf) > int(target_max_sec * SR):
        yf = yf[: int(target_max_sec * SR)].copy()
        fo = min(len(yf) // 4, int(0.03 * SR))
        if fo > 1:
            yf[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    return yf.astype(np.float32), len(yf) / SR


def make_caption_chunks(text, t_start, t_end):
    words = text.strip().split()
    if not words:
        return []
    chunks = []
    i = 0
    while i < len(words):
        rem = len(words) - i
        if rem <= 3:
            take = rem
        elif rem == 4:
            take = 2
        else:
            w0, w1 = words[i], words[i + 1] if i + 1 < len(words) else ""
            if re.search(r"[.!?,;:]$", w0):
                take = 1 if len(w0) > 5 else 2
            elif re.search(r"[.!?,;:]$", w1) or len(w0) + len(w1) >= 14:
                take = 2
            else:
                take = 3 if (i + 2 < len(words) and len(words[i + 2]) <= 6) else 2
        chunks.append(" ".join(words[i : i + take]))
        i += take
    weights = [max(3, sum(len(ch) for ch in c) + 2) for c in chunks]
    total_w = sum(weights)
    span = max(0.3, t_end - t_start)
    cur = t_start
    out = []
    for idx, (chunk, w) in enumerate(zip(chunks, weights)):
        dt = span * (w / total_w)
        nxt = t_end if idx == len(chunks) - 1 else round(cur + dt, 2)
        clean = re.sub(r'[,"\']', "", chunk).strip()
        out.append([round(cur, 2), clean.upper(), nxt])
        cur = nxt
    return out


def mix_voice_and_music(vo, music, sfx_bus, mix_cfg):
    n = len(vo)
    mono_vo = np.mean(np.abs(vo), axis=1)
    win = int(0.20 * SR)
    kernel = signal.windows.hann(win).astype(np.float32)
    kernel /= kernel.sum()
    env = np.convolve(mono_vo, kernel, mode="same")
    duck = np.clip(env / float(mix_cfg.get("duckThreshold", 0.045)), 0.0, 1.0)
    duck_music = (1.0 - float(mix_cfg.get("duckMusic", 0.68)) * duck)[:, None]
    duck_sfx = (1.0 - float(mix_cfg.get("duckSfx", 0.25)) * duck)[:, None]
    out = (
        vo * float(mix_cfg.get("voiceGain", 1.25))
        + music * duck_music
        + sfx_bus * float(mix_cfg.get("sfxGain", 0.35)) * duck_sfx
    )
    out = np.tanh(out * 1.04) / np.tanh(1.04)
    out = np.clip(out, -0.96, 0.96).astype(np.float32)
    fi = int(0.06 * SR)
    fo = int(0.25 * SR)
    out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return out


def loudnorm_wav(in_wav, out_wav, loudnorm="loudnorm=I=-14:TP=-1.5:LRA=11"):
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(in_wav), "-af", loudnorm, "-ar", str(SR), "-ac", "2", str(out_wav)],
        check=True,
    )


def render_clean_intro_audio(music_path, out_wav):
    dur = 2.80
    n = int(round(dur * SR))
    bed = decode_music_bed(music_path, dur, gain=0.42)
    # Four warm subtle face-pop thumps at 0.05, 0.48, 0.92, 1.36 + quiet 1.0s fade into silence
    for ts in (0.04, 0.47, 0.91, 1.35):
        place_stereo(bed, soft_thump(66.0, 0.20, 0.55), ts, gain=0.65)
    fade_start = int(1.65 * SR)
    fade_end = int(1.95 * SR)
    bed[fade_start:fade_end] *= np.linspace(1.0, 0.06, fade_end - fade_start, dtype=np.float32)[:, None]
    bed[fade_end:] *= 0.04
    tmp = out_wav.with_suffix(".pre.wav")
    sf.write(str(tmp), bed, SR)
    loudnorm_wav(tmp, out_wav)
    tmp.unlink(missing_ok=True)


def run_revoice_fit(proj_dir, music_path, in_mp4, out_mp4, force=False):
    api_key = load_api_key()
    cast, mix_cfg = load_lore_audio_config()
    meta_path = proj_dir / "audio" / "vo_meta.json"
    meta_data = json.loads(meta_path.read_text(encoding="utf-8"))
    lines = meta_data["lines"]
    main_dur = float(meta_data["duration"])

    gem_dir = proj_dir / "audio" / "gemini_lines"
    gem_dir.mkdir(parents=True, exist_ok=True)

    n_main = int(round(main_dur * SR))
    vo = np.zeros((n_main, 2), dtype=np.float32)
    sfx_bus = np.zeros((n_main, 2), dtype=np.float32)

    print(f"[revoice-fit] {proj_dir.name}: {len(lines)} lines, main_dur={main_dur:.2f}s, music={Path(music_path).name}")
    for pos, item in enumerate(lines):
        idx = pos + 1
        spk = item.get("speaker", "narrator")
        spec = cast.get(spk) or cast["narrator"]
        wav_path = gem_dir / f"line_{idx:02d}.wav"
        if not force and wav_path.exists():
            pass
        else:
            _, used_model = call_gemini_tts(api_key, item["text"], spec["voice"], spec["style"], wav_path, speaker=spk)
            print(f"  #{idx:02d} [{spk:13s}] ({used_model}/{spec['voice']}) synthesized", flush=True)

        t_start = float(item["start"])
        next_start = float(lines[pos + 1]["start"]) if pos + 1 < len(lines) else main_dur - 0.35
        target_max = max(float(item["end"]) - t_start + 0.14, next_start - t_start - 0.10)
        fit_tmp = gem_dir / f"line_{idx:02d}_fit.wav"
        y_fit, dur_fit = time_stretch_fit(wav_path, fit_tmp, target_max)
        fit_tmp.unlink(missing_ok=True)
        place_stereo(vo, y_fit, t_start, gain=1.0, pan=0.0)
        print(f"  #{idx:02d} [{spk:13s}] @ {t_start:6.2f}s dur={dur_fit:4.2f}s (slot<={target_max:4.2f}s)", flush=True)

    # Gentle impact/transition cue markers on act boundaries or clash landmarks
    lm = meta_data.get("landmarks", {})
    for k_name in ("clashImpact", "slamImpact", "clasp", "act4"):
        if k_name in lm:
            place_stereo(sfx_bus, soft_clash(0.45, 0.50), float(lm[k_name]), gain=0.80)

    music = decode_music_bed(music_path, main_dur, gain=float(mix_cfg.get("musicGain", 0.24)))
    raw_mix = mix_voice_and_music(vo, music, sfx_bus, mix_cfg)
    raw_main_wav = proj_dir / "audio" / "gemini_main_raw.wav"
    norm_main_wav = proj_dir / "audio" / "gemini_main_mix.wav"
    sf.write(str(raw_main_wav), raw_mix, SR)
    loudnorm_wav(raw_main_wav, norm_main_wav, mix_cfg.get("loudnorm", "loudnorm=I=-14:TP=-1.5:LRA=11"))
    raw_main_wav.unlink(missing_ok=True)

    intro_wav = proj_dir / "audio" / "gemini_intro.wav"
    render_clean_intro_audio(music_path, intro_wav)

    y_intro, _ = sf.read(str(intro_wav), dtype="float32")
    y_main, _ = sf.read(str(norm_main_wav), dtype="float32")
    full_audio = np.vstack([y_intro, y_main]).astype(np.float32)
    full_wav = proj_dir / "audio" / "gemini_full_with_intro.wav"
    sf.write(str(full_wav), full_audio, SR)

    out_tmp = Path(out_mp4).with_suffix(".tmp_mux.mp4")
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error",
            "-i", str(in_mp4),
            "-i", str(full_wav),
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "copy",
            "-c:a", "aac", "-b:a", str(mix_cfg.get("aacBitrate", "192k")),
            "-ar", str(SR), "-ac", "2",
            "-shortest", "-movflags", "+faststart",
            str(out_tmp),
        ],
        check=True,
    )
    out_tmp.replace(out_mp4)
    # Also update audio.m4a preview
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(norm_main_wav), "-c:a", "aac", "-b:a", "192k", str(proj_dir / "audio.m4a")],
        check=True,
    )
    print(f"REVOICE_FIT_OK -> {out_mp4}")


def run_build_new(proj_dir, music_path, force=False):
    api_key = load_api_key()
    cast, mix_cfg = load_lore_audio_config()
    raw_script = json.loads((proj_dir / "script.json").read_text(encoding="utf-8"))
    items = raw_script["lines"] if isinstance(raw_script, dict) else raw_script

    gem_dir = proj_dir / "audio" / "gemini_lines"
    gem_dir.mkdir(parents=True, exist_ok=True)

    lines_audio = []
    meta = []
    captions = []
    cur_t = 0.12

    print(f"[build-new] {proj_dir.name}: {len(items)} lines, music={Path(music_path).name}")
    for pos, item in enumerate(items):
        idx = int(item.get("id", pos + 1))
        spk = item.get("speaker", "narrator")
        text = item["text"]
        pause_after = float(item.get("pauseAfter", 0.12))
        spec = cast.get(spk) or cast["narrator"]
        wav_path = gem_dir / f"line_{idx:02d}.wav"

        if not force and wav_path.exists():
            y, _ = sf.read(str(wav_path), dtype="float32")
            used_model = "cached"
        else:
            y, used_model = call_gemini_tts(api_key, text, spec["voice"], spec["style"], wav_path, speaker=spk)

        dur = len(y) / SR
        start = round(cur_t, 3)
        end = round(cur_t + dur, 3)
        lines_audio.append((start, y))
        meta.append({
            "id": idx,
            "shot": item["shot"],
            "act": item["act"],
            "speaker": spk,
            "start": start,
            "dur": round(dur, 3),
            "end": end,
            "pauseAfter": pause_after,
            "text": text,
        })
        captions.extend(make_caption_chunks(text, start, end))
        print(f"  #{idx:02d} Shot {item['shot']:02d} [{spk:13s}] ({used_model}) {start:6.2f}s -> {end:6.2f}s ({dur:4.2f}s)", flush=True)
        cur_t = end + pause_after

    main_dur = round(math.ceil((cur_t + 0.65) * 10.0) / 10.0, 2)
    print(f"\nComputed MAIN_DUR = {main_dur:.2f}s (total with 2.80s intro = {main_dur + 2.80:.2f}s)")
    if main_dur < 27.0:
        raise RuntimeError(f"MAIN_DUR={main_dur:.2f}s < 27.0s threshold!")

    n_main = int(round(main_dur * SR))
    vo = np.zeros((n_main, 2), dtype=np.float32)
    for start, y in lines_audio:
        place_stereo(vo, y, start, gain=1.0, pan=0.0)

    sfx_bus = np.zeros((n_main, 2), dtype=np.float32)
    music = decode_music_bed(music_path, main_dur, gain=float(mix_cfg.get("musicGain", 0.24)))
    raw_mix = mix_voice_and_music(vo, music, sfx_bus, mix_cfg)

    audio_dir = proj_dir / "audio"
    raw_wav = audio_dir / "main_mix_raw.wav"
    out_wav = audio_dir / "main_mix.wav"
    sf.write(str(raw_wav), raw_mix, SR)
    loudnorm_wav(raw_wav, out_wav, mix_cfg.get("loudnorm", "loudnorm=I=-14:TP=-1.5:LRA=11"))
    raw_wav.unlink(missing_ok=True)

    out_meta = {
        "duration": main_dur,
        "totalWithIntro": round(main_dur + 2.80, 2),
        "musicTrack": Path(music_path).name,
        "audioMix": mix_cfg,
        "lines": meta,
        "captions": captions,
    }
    (audio_dir / "vo_meta.json").write_text(json.dumps(out_meta, indent=2), encoding="utf-8")
    (audio_dir / "captions.json").write_text(json.dumps(captions, indent=2), encoding="utf-8")
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(out_wav), "-c:a", "aac", "-b:a", str(mix_cfg.get("aacBitrate", "192k")), str(proj_dir / "audio.m4a")],
        check=True,
    )
    print(f"BUILD_NEW_OK -> {out_wav} ({main_dur:.2f}s)")


def call_gemini_batch_tts(api_key, texts, voice, style, batch_wav):
    now = time.monotonic()
    joined_inter = "\n\n<long pause> <long pause>\n\n".join(texts)
    for model in INTERACTIONS_MODELS:
        if model in _MODEL_EXHAUSTED or now < _MODEL_COOLDOWN_UNTIL.get(model, 0.0):
            continue
        try:
            _, used = _call_interactions_tts(api_key, model, joined_inter, voice, style, batch_wav, do_trim=False)
            return used
        except Exception as e:
            print(f"  [batch/{model}] unavailable ({str(e)[:120]})", flush=True)
    joined_gc = (
        f"Speak each paragraph below clearly in a {style} tone, leaving two full seconds of complete silence between paragraphs:\n\n"
        + "\n\n...\n\n".join(texts)
    )
    for model in GENERATE_CONTENT_MODELS:
        if model in _MODEL_EXHAUSTED or now < _MODEL_COOLDOWN_UNTIL.get(model, 0.0):
            continue
        try:
            _, used = _call_generate_content_tts(api_key, model, joined_gc, voice, batch_wav, do_trim=False)
            return used
        except Exception as e:
            print(f"  [batch/{model}] unavailable ({str(e)[:120]})", flush=True)
    return None


def _synthesize_batch_with_edge(entries, summary_rows):
    for ep_label, idx, spk, text, out_path in entries:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        y, used_model = call_edge_tts(text, spk, out_path)
        dur = len(y) / SR
        words = max(1, len(text.split()))
        exp_sec = max(0.8, words / 2.65)
        summary_rows.append((ep_label, idx, spk, used_model, dur, dur / exp_sec))
        print(f"    -> {ep_label} line_{idx:02d}.wav [{spk}] ({used_model}) {dur:.2f}s", flush=True)


def run_batch_season(scratch_root, force=False):
    scratch_root = Path(scratch_root)
    api_key = load_api_key()
    cast, _ = load_lore_audio_config()

    narrator_batches = []
    char_groups = {}

    for ep in range(2, 11):
        ep_label = f"ep{ep:02d}"
        ep_dir = scratch_root / f"fruit-wars-ep{ep:02d}"
        src_path = ep_dir / ("audio/vo_meta.json" if ep <= 4 else "script.json")
        if not src_path.exists():
            continue
        data = json.loads(src_path.read_text(encoding="utf-8"))
        lines = data["lines"] if isinstance(data, dict) else data
        gem_dir = ep_dir / "audio" / "gemini_lines"
        gem_dir.mkdir(parents=True, exist_ok=True)

        ep_narr = []
        for pos, item in enumerate(lines):
            idx = int(item.get("id", pos + 1)) if ep >= 5 else (pos + 1)
            spk = item.get("speaker", "narrator")
            wav_path = gem_dir / f"line_{idx:02d}.wav"
            if not force and wav_path.exists():
                continue
            entry = (ep_label, idx, spk, item["text"], wav_path)
            if spk == "narrator":
                ep_narr.append(entry)
            else:
                char_groups.setdefault(spk, []).append(entry)
        if ep_narr:
            narrator_batches.append((f"{ep_label}/narrator", "narrator", ep_narr))

    batches = []
    for spk in sorted(char_groups.keys()):
        batches.append((f"season/{spk}", spk, char_groups[spk]))
    batches.extend(narrator_batches)

    if not batches:
        print("[batch-season] All ep02..ep10 voice lines already cached.")
        return

    tmp_dir = scratch_root / "_batch_tts_tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    summary_rows = []
    print(f"[batch-season] Processing {len(batches)} speaker/episode batches...")

    for batch_name, spk, entries in batches:
        spec = cast.get(spk) or cast["narrator"]
        texts = [e[3] for e in entries]
        out_paths = [e[4] for e in entries]
        batch_wav = tmp_dir / f"{batch_name.replace('/', '_')}.wav"
        print(f"  Batch {batch_name} ({len(entries)} lines, voice={spec['voice']})...", flush=True)

        used_model = call_gemini_batch_tts(api_key, texts, spec["voice"], spec["style"], batch_wav)
        if used_model:
            ok, msg = split_batched_wav(batch_wav, texts, out_paths)
            batch_wav.unlink(missing_ok=True)
            if ok:
                print(f"    GEMINI SPLIT OK ({used_model}): {msg}", flush=True)
                for ep_label, idx, s, text, out_p in entries:
                    y, _ = sf.read(str(out_p), dtype="float32")
                    dur = len(y) / SR
                    exp_sec = max(0.8, max(1, len(text.split())) / 2.65)
                    summary_rows.append((ep_label, idx, s, used_model, dur, dur / exp_sec))
                continue
            print(f"    GEMINI SPLIT FAILED ({used_model}): {msg} -> falling back to Edge Neural...", flush=True)
        else:
            batch_wav.unlink(missing_ok=True)
            print(f"    Gemini quota unavailable -> synthesizing batch via Edge Neural...", flush=True)

        _synthesize_batch_with_edge(entries, summary_rows)

    print("\n=== BATCH SEASON SUMMARY ===")
    for ep_label, idx, spk, mod, dur, ratio in sorted(summary_rows):
        print(f"  {ep_label} line_{idx:02d} [{spk:13s}] model={mod:32s} dur={dur:4.2f}s ratio={ratio:.2f}")
    print(f"BATCH_SEASON_OK: {len(summary_rows)} lines cached.")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--revoice-fit", action="store_true")
    p.add_argument("--build-new", action="store_true")
    p.add_argument("--clean-intro", action="store_true")
    p.add_argument("--batch-season", metavar="SCRATCH_ROOT")
    p.add_argument("--music")
    p.add_argument("--in-mp4")
    p.add_argument("--out-mp4")
    p.add_argument("--force", action="store_true")
    args = p.parse_args()

    if args.batch_season:
        run_batch_season(args.batch_season, force=args.force)
        return
    if not args.music:
        p.error("--music is required for --revoice-fit, --build-new, and --clean-intro")

    if args.clean_intro:
        tmp_wav = Path(args.in_mp4).with_suffix(".clean_intro.wav")
        render_clean_intro_audio(args.music, tmp_wav)
        tmp_out = Path(args.out_mp4).with_suffix(".tmp_intro.mp4")
        subprocess.run(
            [
                FFMPEG, "-y", "-v", "error",
                "-i", args.in_mp4, "-i", str(tmp_wav),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
                "-shortest", "-movflags", "+faststart", str(tmp_out),
            ],
            check=True,
        )
        tmp_wav.unlink(missing_ok=True)
        tmp_out.replace(args.out_mp4)
        print(f"CLEAN_INTRO_OK -> {args.out_mp4}")
    elif args.revoice_fit:
        run_revoice_fit(ROOT, args.music, args.in_mp4, args.out_mp4, force=args.force)
    elif args.build_new:
        run_build_new(ROOT, args.music, force=args.force)
    else:
        p.error("Pass --revoice-fit, --build-new, --clean-intro, or --batch-season")


if __name__ == "__main__":
    main()
