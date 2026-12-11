r"""Local Kokoro Multi-Speaker Dialogue + Clash_Defiant Orchestral Audio Engine for Fruit Wars.

Combines the original local multi-speaker Kokoro ONNX voice cast (zero API limits)
with warm sidechain-ducked studio orchestral background music (`Clash_Defiant.mp3`)
and clean mastering (zero buzzing sawtooth synths, zero white-noise hiss).

Usage:
  1) Remix an existing EP MP4 using saved Kokoro `audio/vo_lines/` onto locked timings:
     python kokoro_orchestral_audio.py --remix-existing --in-mp4 <in.mp4> --out-mp4 <out.mp4>

  2) Synthesize new Kokoro dialogue + captions + vo_meta.json + orchestral mix from script.json:
     python kokoro_orchestral_audio.py --build-new [--music <track.mp3>] [--force]
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
ROOT = Path.cwd()
ENGINE_ROOT = Path(__file__).resolve().parent
REPO_CANDIDATES = [
    ENGINE_ROOT.parents[2] if len(ENGINE_ROOT.parents) >= 3 else ENGINE_ROOT,
    Path("/Users/deadpixel/Documents/fruit_wars_animation-skills"),
    Path(r"C:\Users\vladi\.gemini\antigravity\scratch\animation-skills"),
    Path.home() / ".gemini" / "config" / "plugins" / "animation-skills",
]
DEFAULT_MUSIC = next(
    (r / "kit" / "music" / "Clash_Defiant.mp3" for r in REPO_CANDIDATES if (r / "kit" / "music" / "Clash_Defiant.mp3").exists()),
    REPO_CANDIDATES[-1] / "kit" / "music" / "Clash_Defiant.mp3",
)
PLUGIN_MUSIC = Path.home() / ".gemini" / "config" / "plugins" / "animation-skills" / "kit" / "music" / "Clash_Defiant.mp3"

LORE_CANDIDATES = [r / "lore" / "factions.json" for r in REPO_CANDIDATES]

DEFAULT_VOICE_CAST = {
    "narrator": {
        "blend": [["am_onyx", 0.62], ["am_fenrir", 0.38]],
        "lang": "en-us",
        "speed": 1.12,
        "pitchSemitones": 0.0,
        "style": "epic_trailer",
    },
    "crisp": {
        "blend": [["am_fenrir", 0.78], ["am_onyx", 0.22]],
        "lang": "en-us",
        "speed": 1.08,
        "pitchSemitones": -0.5,
        "style": "helmet_general",
    },
    "zest": {
        "voice": "am_puck",
        "lang": "en-us",
        "speed": 1.18,
        "pitchSemitones": 1.2,
        "style": "fierce_raider",
    },
    "bosc": {
        "voice": "bm_george",
        "lang": "en-gb",
        "speed": 1.07,
        "pitchSemitones": 0.0,
        "style": "tactical_engineer",
    },
    "damson": {
        "blend": [["bm_fable", 0.70], ["bm_lewis", 0.30]],
        "lang": "en-gb",
        "speed": 1.04,
        "pitchSemitones": -1.0,
        "style": "shadow_marshal",
    },
    "soldier_apple": {"voice": "am_liam", "lang": "en-us", "speed": 1.12, "pitchSemitones": 0.0, "style": "helmet_general"},
    "soldier_lemon": {"voice": "am_eric", "lang": "en-us", "speed": 1.16, "pitchSemitones": 0.5, "style": "fierce_raider"},
    "soldier_pear": {"voice": "bm_daniel", "lang": "en-gb", "speed": 1.09, "pitchSemitones": 0.0, "style": "tactical_engineer"},
    "soldier_plum": {"voice": "af_nova", "lang": "en-us", "speed": 1.11, "pitchSemitones": -0.3, "style": "shadow_marshal"},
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
    for cand in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"):
        if os.path.exists(cand):
            return cand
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


def resolve_default_music(explicit=None):
    if explicit:
        p = Path(explicit)
        if p.exists():
            return p
    for p in (DEFAULT_MUSIC, PLUGIN_MUSIC):
        if p.exists():
            return p
    raise FileNotFoundError("Clash_Defiant.mp3 not found.")


def find_kit_models(proj_dir):
    candidates = [
        proj_dir.parent / "animation-skills" / "kit" / "models",
        proj_dir.parent.parent / "kit" / "models",
        *(r / "kit" / "models" for r in REPO_CANDIDATES),
    ]
    for d in candidates:
        if (d / "kokoro-v1.0.onnx").exists() and (d / "voices-v1.0.bin").exists():
            return d
    raise FileNotFoundError(f"Kokoro ONNX models not found in any of: {candidates}")


def load_lore_config():
    cast = dict(DEFAULT_VOICE_CAST)
    mix = dict(DEFAULT_MIX)
    for p in LORE_CANDIDATES:
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data.get("voiceCast"), dict):
                cast.update(data["voiceCast"])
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


def bp(x, lo, hi, order=2):
    nyq = SR * 0.5
    b, a = signal.butter(order, [max(1e-4, lo / nyq), min(0.98, hi / nyq)], "band")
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


def init_kokoro(proj_dir):
    from kokoro_onnx import Kokoro, EspeakConfig
    import espeakng_loader

    models_dir = find_kit_models(proj_dir)
    data = espeakng_loader.get_data_path()
    if len(data) > 100:
        short = os.path.join(tempfile.gettempdir(), "kokoro-espeak-ng-data")
        if not os.path.exists(os.path.join(short, "phontab")):
            shutil.rmtree(short, ignore_errors=True)
            shutil.copytree(data, short)
        data = short
    espeak = EspeakConfig(lib_path=espeakng_loader.get_library_path(), data_path=data)
    return Kokoro(
        str(models_dir / "kokoro-v1.0.onnx"),
        str(models_dir / "voices-v1.0.bin"),
        espeak_config=espeak,
    )


def resolve_voice_vector(kokoro, spec):
    if "blend" in spec and spec["blend"]:
        vec = None
        w_sum = 0.0
        for vname, weight in spec["blend"]:
            v = kokoro.get_voice_style(vname)
            vec = v * float(weight) if vec is None else vec + v * float(weight)
            w_sum += float(weight)
        if w_sum > 1e-6:
            vec = vec / w_sum
        return vec.astype(np.float32)
    return spec.get("voice") or "am_onyx"


def polish_voice(y, style="epic_trailer"):
    if y.ndim > 1:
        y = np.mean(y, axis=1)
    y = y.astype(np.float32)
    if style == "epic_trailer":
        y = hp(y, 72.0, 2)
        chest = bp(y, 105.0, 240.0, 2)
        presence = bp(y, 2600.0, 5200.0, 2)
        y = y + chest * 0.24 + presence * 0.22
        y = np.tanh(y * 1.38) / np.tanh(1.38)
    elif style == "helmet_general":
        y = hp(y, 90.0, 2)
        helm = bp(y, 480.0, 1150.0, 2)
        presence = bp(y, 2200.0, 4400.0, 2)
        y = y + helm * 0.16 + presence * 0.20
        y = np.tanh(y * 1.35) / np.tanh(1.35)
    elif style == "shadow_marshal":
        y = hp(y, 85.0, 2)
        y = lp(y, 5800.0, 2) + bp(y, 1800.0, 3800.0, 2) * 0.16
        y = np.tanh(y * 1.32) / np.tanh(1.32)
    else:
        y = hp(y, 95.0, 2) + bp(y, 2400.0, 4800.0, 2) * 0.18
        y = np.tanh(y * 1.28) / np.tanh(1.28)

    peak = float(np.max(np.abs(y))) + 1e-6
    y = (y * (0.88 / peak)).astype(np.float32)
    fi = min(len(y) // 4, int(0.012 * SR))
    fo = min(len(y) // 4, int(0.025 * SR))
    if fi > 1:
        y[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    if fo > 1:
        y[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    return pan_stereo(y, 0.0)


def synthesize_kokoro_line(kokoro, cast, speaker_id, text, out_path):
    spec = cast.get(speaker_id) or cast["narrator"]
    voice_arg = resolve_voice_vector(kokoro, spec)
    lang = spec.get("lang", "en-us")
    speed = float(spec.get("speed", 1.04))
    pitch_st = float(spec.get("pitchSemitones", 0.0))

    raw, sr_in = kokoro.create(text, voice=voice_arg, speed=speed, lang=lang)
    nz = np.where(np.abs(raw) > 0.008)[0]
    if len(nz) > 0:
        raw = raw[max(0, nz[0] - int(0.015 * sr_in)) : min(len(raw), nz[-1] + int(0.035 * sr_in))]

    g = math.gcd(SR, int(sr_in))
    y = signal.resample_poly(raw, SR // g, int(sr_in) // g).astype(np.float32)

    if abs(pitch_st) > 0.05:
        raw_tmp = out_path.with_suffix(".raw_tmp.wav")
        sf.write(str(raw_tmp), y, SR)
        pf = 2.0 ** (pitch_st / 12.0)
        tempo = float(np.clip(1.0 / pf, 0.72, 1.38))
        af = f"asetrate={SR * pf:.2f},aresample={SR},atempo={tempo:.4f}"
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", str(raw_tmp), "-af", af, str(out_path)],
            check=True,
        )
        raw_tmp.unlink(missing_ok=True)
        y, _ = sf.read(str(out_path), dtype="float32")
    else:
        sf.write(str(out_path), y, SR)

    dur = len(y) / SR
    st = polish_voice(y, style=spec.get("style", "epic_trailer"))
    return st, dur


def decode_music_bed(music_path, total_sec, gain=0.24):
    cmd = [FFMPEG, "-y", "-v", "error", "-i", str(music_path), "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", str(SR), "pipe:1"]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, check=True)
    raw = np.frombuffer(proc.stdout, dtype=np.float32).reshape(-1, 2)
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
    bed = decode_music_bed(music_path, dur, gain=0.42)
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


def run_remix_existing(proj_dir, music_path, in_mp4, out_mp4):
    cast, mix_cfg = load_lore_config()
    meta_path = proj_dir / "audio" / "vo_meta.json"
    meta_data = json.loads(meta_path.read_text(encoding="utf-8"))
    lines = meta_data["lines"]
    main_dur = float(meta_data["duration"])

    vo_dir = proj_dir / "audio" / "vo_lines"
    zero_indexed = (vo_dir / "line_00.wav").exists()

    n_main = int(round(main_dur * SR))
    vo = np.zeros((n_main, 2), dtype=np.float32)
    sfx_bus = np.zeros((n_main, 2), dtype=np.float32)

    print(f"[remix-existing] {proj_dir.name}: {len(lines)} lines, zero_indexed={zero_indexed}, main_dur={main_dur:.2f}s, music={music_path.name}")
    for pos, item in enumerate(lines):
        file_idx = pos if zero_indexed else (pos + 1)
        wav_path = vo_dir / f"line_{file_idx:02d}.wav"
        if not wav_path.exists():
            raise FileNotFoundError(f"Missing Kokoro WAV: {wav_path}")
        y, sr_in = sf.read(str(wav_path), dtype="float32")
        if sr_in != SR:
            g = math.gcd(SR, int(sr_in))
            y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)
        spk = item.get("speaker", "narrator")
        spec = cast.get(spk) or cast["narrator"]
        st = polish_voice(y, style=spec.get("style", "epic_trailer"))
        t_start = float(item["start"])
        place_stereo(vo, st, t_start, gain=1.0, pan=0.0)
        print(f"  #{pos+1:02d} ({wav_path.name}) [{spk:13s}] @ {t_start:6.2f}s dur={len(y)/SR:4.2f}s", flush=True)

    lm = meta_data.get("landmarks", {})
    for k_name in ("clashImpact", "slamImpact", "clasp", "act4"):
        if k_name in lm:
            place_stereo(sfx_bus, soft_clash(0.45, 0.50), float(lm[k_name]), gain=0.80)

    music = decode_music_bed(music_path, main_dur, gain=float(mix_cfg.get("musicGain", 0.24)))
    raw_mix = mix_voice_and_music(vo, music, sfx_bus, mix_cfg)

    audio_dir = proj_dir / "audio"
    raw_main_wav = audio_dir / "kokoro_orch_raw.wav"
    norm_main_wav = audio_dir / "kokoro_orch_main.wav"
    sf.write(str(raw_main_wav), raw_mix, SR)
    loudnorm_wav(raw_main_wav, norm_main_wav, mix_cfg.get("loudnorm", "loudnorm=I=-14:TP=-1.5:LRA=11"))
    raw_main_wav.unlink(missing_ok=True)

    intro_wav = audio_dir / "kokoro_orch_intro.wav"
    render_clean_intro_audio(music_path, intro_wav)

    y_intro, _ = sf.read(str(intro_wav), dtype="float32")
    y_main, _ = sf.read(str(norm_main_wav), dtype="float32")
    full_audio = np.vstack([y_intro, y_main]).astype(np.float32)
    full_wav = audio_dir / "kokoro_orch_full.wav"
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
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(norm_main_wav), "-c:a", "aac", "-b:a", str(mix_cfg.get("aacBitrate", "192k")), str(proj_dir / "audio.m4a")],
        check=True,
    )
    print(f"REMIX_EXISTING_OK -> {out_mp4}")


def run_build_new(proj_dir, music_path, force=False, min_dur=27.0):
    cast, mix_cfg = load_lore_config()
    raw_script = json.loads((proj_dir / "script.json").read_text(encoding="utf-8"))
    items = raw_script["lines"] if isinstance(raw_script, dict) else raw_script

    vo_dir = proj_dir / "audio" / "vo_lines"
    vo_dir.mkdir(parents=True, exist_ok=True)

    kokoro = None
    lines_audio = []
    meta = []
    captions = []
    cur_t = 0.12

    print(f"[build-new-kokoro] {proj_dir.name}: {len(items)} lines, music={music_path.name}")
    for pos, item in enumerate(items):
        idx = int(item.get("id", pos + 1))
        spk = item.get("speaker", "narrator")
        text = item["text"]
        pause_after = float(item.get("pauseAfter", 0.12))
        spec = cast.get(spk) or cast["narrator"]
        wav_path = vo_dir / f"line_{idx:02d}.wav"

        if not force and wav_path.exists():
            y, sr_in = sf.read(str(wav_path), dtype="float32")
            if sr_in != SR:
                g = math.gcd(SR, int(sr_in))
                y = signal.resample_poly(y, SR // g, int(sr_in) // g).astype(np.float32)
            dur = len(y) / SR
            st = polish_voice(y, style=spec.get("style", "epic_trailer"))
            src_mode = "cached"
        else:
            if kokoro is None:
                kokoro = init_kokoro(proj_dir)
            st, dur = synthesize_kokoro_line(kokoro, cast, spk, text, wav_path)
            src_mode = "kokoro"

        start = round(cur_t, 3)
        end = round(cur_t + dur, 3)
        lines_audio.append((start, st))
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
        print(f"  #{idx:02d} Shot {item['shot']:02d} [{spk:13s}] ({src_mode}) {start:6.2f}s -> {end:6.2f}s ({dur:4.2f}s)", flush=True)
        cur_t = end + pause_after

    main_dur = round(math.ceil((cur_t + 0.65) * 10.0) / 10.0, 2)
    print(f"\nComputed MAIN_DUR = {main_dur:.2f}s (total with 2.80s intro = {main_dur + 2.80:.2f}s)")
    if main_dur < min_dur:
        raise RuntimeError(f"MAIN_DUR={main_dur:.2f}s < {min_dur:.1f}s threshold!")

    n_main = int(round(main_dur * SR))
    vo = np.zeros((n_main, 2), dtype=np.float32)
    for start, st in lines_audio:
        place_stereo(vo, st, start, gain=1.0, pan=0.0)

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
        "musicTrack": music_path.name,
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


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--remix-existing", action="store_true")
    p.add_argument("--build-new", action="store_true")
    p.add_argument("--music", default=None)
    p.add_argument("--in-mp4")
    p.add_argument("--out-mp4")
    p.add_argument("--force", action="store_true")
    p.add_argument("--min-dur", type=float, default=27.0)
    args = p.parse_args()

    music_path = resolve_default_music(args.music)
    if args.remix_existing:
        if not args.in_mp4 or not args.out_mp4:
            p.error("--in-mp4 and --out-mp4 are required with --remix-existing")
        run_remix_existing(ROOT, music_path, args.in_mp4, args.out_mp4)
    elif args.build_new:
        run_build_new(ROOT, music_path, force=args.force, min_dur=args.min_dur)
    else:
        p.error("Pass --remix-existing or --build-new")


if __name__ == "__main__":
    main()
