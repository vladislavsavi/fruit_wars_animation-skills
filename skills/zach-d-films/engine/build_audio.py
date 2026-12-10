"""Epic cinematic trailer voiceover + multi-speaker Kokoro cast, war drums,
brass swells, risers, stereo reverb, arena garden ambience, and frame-synced
action + intro SFX for Fruit Wars.

Usage (from project folder):
  <kit>\\.venv\\Scripts\\python.exe build_audio.py [--demo-cast]
Writes:
  audio/vo_lines/line_00.wav ...
  audio/intro_sfx.wav   (2.80 s, 44.1 kHz stereo)
  audio/main_mix.wav    (18.00 s, 44.1 kHz stereo)
  audio/final_mix.wav   (20.80 s, 44.1 kHz stereo)
  audio.m4a             (18.00 s AAC preview for index.html)
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
INTRO_DUR = 2.80
MAIN_DUR = 18.00
TOTAL_DUR = INTRO_DUR + MAIN_DUR
N_INTRO = int(round(INTRO_DUR * SR))
N_TOTAL = int(round(TOTAL_DUR * SR))

ROOT = Path(__file__).resolve().parent
WIN_FFMPEG_CANDIDATES = [
    os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe"),
]

DEFAULT_VOICE_CAST = {
    "narrator": {
        "blend": [["am_onyx", 0.62], ["am_fenrir", 0.38]],
        "lang": "en-us",
        "speed": 1.05,
        "pitchSemitones": 0.0,
        "style": "epic_trailer",
    },
    "narrator_explainer": {
        "voice": "am_adam",
        "lang": "en-us",
        "speed": 1.08,
        "pitchSemitones": 0.0,
        "style": "explainer",
    },
    "crisp": {
        "blend": [["am_fenrir", 0.78], ["am_onyx", 0.22]],
        "lang": "en-us",
        "speed": 1.00,
        "pitchSemitones": -0.5,
        "style": "helmet_general",
    },
    "zest": {
        "voice": "am_puck",
        "lang": "en-us",
        "speed": 1.14,
        "pitchSemitones": 1.2,
        "style": "fierce_raider",
    },
    "bosc": {
        "voice": "bm_george",
        "lang": "en-gb",
        "speed": 1.00,
        "pitchSemitones": 0.0,
        "style": "tactical_engineer",
    },
    "damson": {
        "blend": [["bm_fable", 0.70], ["bm_lewis", 0.30]],
        "lang": "en-gb",
        "speed": 0.96,
        "pitchSemitones": -1.0,
        "style": "shadow_marshal",
    },
    "soldier_apple": {"voice": "am_liam", "lang": "en-us", "speed": 1.06, "pitchSemitones": 0.0, "style": "helmet_general"},
    "soldier_lemon": {"voice": "am_eric", "lang": "en-us", "speed": 1.12, "pitchSemitones": 0.5, "style": "fierce_raider"},
    "soldier_pear": {"voice": "bm_daniel", "lang": "en-gb", "speed": 1.02, "pitchSemitones": 0.0, "style": "tactical_engineer"},
    "soldier_plum": {"voice": "af_nova", "lang": "en-us", "speed": 1.04, "pitchSemitones": -0.3, "style": "shadow_marshal"},
}


def find_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    for c in WIN_FFMPEG_CANDIDATES:
        if os.path.exists(c):
            return c
    pkg = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Packages"))
    if pkg.exists():
        for p in pkg.glob("Gyan.FFmpeg*/*/bin/ffmpeg.exe"):
            return str(p)
        for p in pkg.glob("Gyan.FFmpeg*/*/*/bin/ffmpeg.exe"):
            return str(p)
    return "ffmpeg"


FFMPEG = find_ffmpeg()


def find_kit_models():
    candidates = [
        ROOT.parent / "animation-skills" / "kit" / "models",
        ROOT.parent.parent / "kit" / "models",
        ROOT.parent.parent.parent / "kit" / "models",
        Path.home() / ".gemini" / "config" / "plugins" / "animation-skills" / "kit" / "models",
    ]
    for d in candidates:
        if (d / "kokoro-v1.0.onnx").exists() and (d / "voices-v1.0.bin").exists():
            return d
    raise FileNotFoundError(f"Kokoro models not found in any of: {candidates}")


DEFAULT_AUDIO_MIX = {
    "sampleRate": 44100,
    "channels": 2,
    "voiceGain": 1.24,
    "musicGain": 0.55,
    "ambienceGain": 0.78,
    "sfxGain": 0.88,
    "duckThreshold": 0.055,
    "duckMusic": 0.76,
    "duckAmbience": 0.62,
    "duckSfx": 0.30,
    "loudnorm": "loudnorm=I=-14:TP=-1.5:LRA=11",
    "aacBitrate": "192k",
}


def load_audio_config():
    cast = dict(DEFAULT_VOICE_CAST)
    mix = dict(DEFAULT_AUDIO_MIX)
    candidates = [
        ROOT / "lore" / "factions.json",
        ROOT.parent / "animation-skills" / "lore" / "factions.json",
        ROOT.parent.parent / "lore" / "factions.json",
        ROOT.parent.parent.parent / "lore" / "factions.json",
        Path.home() / ".gemini" / "config" / "plugins" / "animation-skills" / "lore" / "factions.json",
    ]
    for p in candidates:
        if p.exists():
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(data.get("voiceCast"), dict):
                    cast.update(data["voiceCast"])
                if isinstance(data.get("audioMix"), dict):
                    mix.update(data["audioMix"])
                print(f"Loaded voiceCast + audioMix from {p}")
                break
            except Exception:
                pass
    return cast, mix


def load_voice_cast():
    cast, _ = load_audio_config()
    return cast


# ---------------- DSP Helpers ----------------
rng = np.random.default_rng(77)


def T(n):
    return np.arange(n, dtype=np.float32) / SR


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
    angle = (p + 1.0) * (np.pi * 0.25)
    return np.column_stack([mono * np.cos(angle), mono * np.sin(angle)]).astype(np.float32)


def stereo_reverb(sig, wet=0.25, decay_sec=0.95):
    """Multi-tap stereo Schroeder hall reverb preserving dry stereo punch."""
    st = sig if sig.ndim == 2 else pan_stereo(sig, 0.0)
    tail_pad = int(decay_sec * SR)
    dry = np.vstack([st, np.zeros((tail_pad, 2), dtype=np.float32)])
    rev = np.zeros_like(dry)
    taps = [
        (0.029, 0.52, -0.65),
        (0.043, 0.44, 0.70),
        (0.067, 0.36, -0.45),
        (0.091, 0.30, 0.55),
        (0.137, 0.22, -0.80),
        (0.193, 0.17, 0.80),
        (0.271, 0.12, -0.35),
        (0.359, 0.08, 0.40),
    ]
    for delay_s, g, pan in taps:
        d = int(delay_s * SR)
        g_l = g * np.cos((pan + 1.0) * np.pi * 0.25)
        g_r = g * np.sin((pan + 1.0) * np.pi * 0.25)
        # Cross-feed L/R subtly for wide cinematic hall space
        rev[d : d + len(st), 0] += st[:, 0] * g_l + st[:, 1] * (g_l * 0.35)
        rev[d : d + len(st), 1] += st[:, 1] * g_r + st[:, 0] * (g_r * 0.35)
    # Warm dark hall damping on reflections
    rev = lp(hp(rev, 110.0, 1), 4600.0, 1)
    # Trim trailing reverb smoothly
    fade_n = int(0.18 * SR)
    rev[-fade_n:] *= np.linspace(1.0, 0.0, fade_n, dtype=np.float32)[:, None]
    return (dry * (1.0 - wet * 0.35) + rev * wet).astype(np.float32)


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


# ---------------- Multi-Speaker Kokoro Synthesizer ----------------
def init_kokoro():
    from kokoro_onnx import Kokoro, EspeakConfig
    import espeakng_loader

    models_dir = find_kit_models()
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


def polish_voice(y, style="epic_trailer", add_reverb=False):
    if style == "epic_trailer":
        y = hp(y, 72.0, 2)
        chest = bp(y, 105.0, 240.0, 2)
        presence = bp(y, 2600.0, 5200.0, 2)
        y = y + chest * 0.26 + presence * 0.28
        y = np.tanh(y * 1.48) / np.tanh(1.48)
    elif style == "helmet_general":
        y = hp(y, 90.0, 2)
        helm = bp(y, 480.0, 1150.0, 2)
        presence = bp(y, 2200.0, 4400.0, 2)
        y = y + helm * 0.18 + presence * 0.22
        y = np.tanh(y * 1.45) / np.tanh(1.45)
    elif style == "shadow_marshal":
        y = hp(y, 85.0, 2)
        y = lp(y, 5800.0, 2) + bp(y, 1800.0, 3800.0, 2) * 0.18
        y = np.tanh(y * 1.38) / np.tanh(1.38)
    else:
        y = hp(y, 95.0, 2) + bp(y, 2400.0, 4800.0, 2) * 0.22
        y = np.tanh(y * 1.32) / np.tanh(1.32)

    peak = float(np.max(np.abs(y))) + 1e-6
    y = (y * (0.90 / peak)).astype(np.float32)
    st = pan_stereo(y, 0.0)
    if add_reverb:
        st = stereo_reverb(st, wet=0.22, decay_sec=0.85)
    return st


def synthesize_line(kokoro, cast, speaker_id, text, raw_path, out_path, max_win=None, pitch_override=None, reverb=False):
    spec = cast.get(speaker_id) or cast["narrator"]
    if spec.get("voice") is None and not spec.get("blend"):
        return None, 0.0
    voice_arg = resolve_voice_vector(kokoro, spec)
    lang = spec.get("lang", "en-us")
    speed = float(spec.get("speed", 1.05))
    pitch_st = float(pitch_override if pitch_override is not None else spec.get("pitchSemitones", 0.0))

    raw, sr_in = kokoro.create(text, voice=voice_arg, speed=speed, lang=lang)
    nz = np.where(np.abs(raw) > 0.008)[0]
    if len(nz) > 0:
        raw = raw[max(0, nz[0] - int(0.015 * sr_in)) : min(len(raw), nz[-1] + int(0.035 * sr_in))]

    g = np.gcd(int(SR), int(sr_in))
    y = signal.resample_poly(raw, SR // g, sr_in // g).astype(np.float32)
    sf.write(str(raw_path), y, SR)

    dur = len(y) / SR
    tempo = 1.0
    if max_win is not None and dur > max_win - 0.04:
        tempo = min(1.38, dur / (max_win - 0.05))

    # Build optional pitch shift + tempo filter cleanly
    filters = []
    if abs(pitch_st) > 0.05:
        pf = 2.0 ** (pitch_st / 12.0)
        filters.append(f"asetrate={SR * pf:.2f},aresample={SR}")
        tempo = np.clip(tempo / pf, 0.65, 1.55)
    if abs(tempo - 1.0) > 0.01:
        filters.append(f"atempo={tempo:.4f}")

    if filters:
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", str(raw_path), "-af", ",".join(filters), str(out_path)],
            check=True,
        )
        y, _ = sf.read(str(out_path), dtype="float32")
    else:
        sf.write(str(out_path), y, SR)

    st = polish_voice(y, style=spec.get("style", "epic_trailer"), add_reverb=reverb)
    return st, len(y) / SR


def synthesize_voice_track(kokoro, cast):
    script_path = ROOT / "script.json"
    with open(script_path, encoding="utf-8") as f:
        items = json.load(f)

    out_dir = ROOT / "audio" / "vo_lines"
    out_dir.mkdir(parents=True, exist_ok=True)
    vo_track = np.zeros((N_TOTAL, 2), dtype=np.float32)
    meta = []

    fallback_windows = [
        (2.84, 2.70), (5.66, 2.92), (8.90, 2.98),
        (12.10, 2.78), (15.08, 2.80), (18.08, 2.60),
    ]

    for i, item in enumerate(items):
        if isinstance(item, str):
            speaker = "narrator"
            text = item
            at_sec, max_win = fallback_windows[i] if i < len(fallback_windows) else (2.84 + i * 2.8, 2.7)
            rev = i == len(items) - 1
        else:
            speaker = item.get("speaker", "narrator")
            text = item["text"]
            at_sec = float(item.get("at", fallback_windows[i][0] if i < len(fallback_windows) else 2.84 + i * 2.8))
            max_win = item.get("window", fallback_windows[i][1] if i < len(fallback_windows) else 2.7)
            rev = bool(item.get("reverb", False))

        raw_wav = out_dir / f"line_{i:02d}_raw.wav"
        fit_wav = out_dir / f"line_{i:02d}.wav"
        st, dur = synthesize_line(kokoro, cast, speaker, text, raw_wav, fit_wav, max_win=max_win, reverb=rev)
        if st is not None:
            place_stereo(vo_track, st, at_sec, gain=1.0)
        meta.append({"i": i, "speaker": speaker, "at": at_sec, "dur": round(dur, 3), "end": round(at_sec + dur, 3), "text": text})
        print(f"  VO[{speaker}] #{i}: at={at_sec:.2f}s dur={dur:.2f}s (win={max_win}) | {text}")

    with open(ROOT / "audio" / "vo_meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    return vo_track


def synthesize_cast_demo(kokoro, cast):
    demo_dir = ROOT / "audio" / "cast_demo"
    demo_dir.mkdir(parents=True, exist_ok=True)
    samples = [
        ("crisp", "Apple Legion! Hold the line!"),
        ("zest", "Lemon Syndicate, strike first!"),
        ("bosc", "Hold the terrace. Every trench by the blueprint."),
        ("damson", "They never watch the mist behind them."),
    ]
    print("Synthesizing multi-character voice cast demo...")
    for spk, line in samples:
        raw_p = demo_dir / f"{spk}_raw.wav"
        out_p = demo_dir / f"{spk}.wav"
        st, dur = synthesize_line(kokoro, cast, spk, line, raw_p, out_p, reverb=False)
        sf.write(str(out_p), st, SR)
        raw_p.unlink(missing_ok=True)
        print(f"  Cast[{spk:6s}]: dur={dur:.2f}s -> {out_p.name}")


# ---------------- Epic Trailer Score, Drums, Brass & SFX ----------------
def taiko_hit(f0=54.0, dur=0.55, power=1.0):
    n = int(dur * SR)
    t = T(n)
    f = f0 * (1.0 + 2.1 * np.exp(-t * 36.0))
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6.5)
    skin = lp(rng.standard_normal(n).astype(np.float32), 620.0) * np.exp(-t * 28.0) * 0.72
    crack = bp(rng.standard_normal(n).astype(np.float32), 900.0, 3200.0) * np.exp(-t * 65.0) * 0.35
    return (sub * 1.15 + skin + crack).astype(np.float32) * power


def war_snare(dur=0.22, power=0.8):
    n = int(dur * SR)
    t = T(n)
    body = np.sin(2 * np.pi * (185.0 * (1.0 + 0.6 * np.exp(-t * 50))) * t) * np.exp(-t * 26.0) * 0.45
    wire = bp(rng.standard_normal(n).astype(np.float32), 1400.0, 6800.0) * np.exp(-t * 22.0) * 0.78
    return (body + wire).astype(np.float32) * power


def brass_braaam(freqs=(73.42, 110.0, 146.83), dur=1.45, attack=0.055):
    """Detuned saw+fifth low brass trailer hit in rich stereo."""
    n = int(dur * SR)
    t = T(n)
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    for f0 in freqs:
        for det in (-0.005, 0.0, 0.006):
            ph = np.cumsum(f0 * (1.0 + det) * (1.0 + 0.003 * np.sin(2 * np.pi * 4.5 * t))) / SR
            saw = 2.0 * (ph % 1.0) - 1.0
            # Filter sweep brightness on attack then dark sustain
            L += lp(saw, 1400.0) * 0.25 if det <= 0 else lp(saw, 1150.0) * 0.12
            R += lp(saw, 1400.0) * 0.25 if det >= 0 else lp(saw, 1150.0) * 0.12
    env = np.minimum(1.0, t / max(0.01, attack)) * np.exp(-np.maximum(0.0, t - attack) * 2.2)
    env[-int(0.08 * SR) :] *= np.linspace(1.0, 0.0, int(0.08 * SR), dtype=np.float32)
    st = np.column_stack([L * env, R * env]).astype(np.float32)
    return lp(st, 2400.0, 2)


def epic_strings(freqs, dur, attack=0.25, gain=0.28):
    n = int(dur * SR)
    t = T(n)
    L = np.zeros(n, dtype=np.float32)
    R = np.zeros(n, dtype=np.float32)
    for idx, f0 in enumerate(freqs):
        vib = 1.0 + 0.004 * np.sin(2 * np.pi * 5.2 * t + idx)
        ph1 = np.cumsum(f0 * 0.996 * vib) / SR
        ph2 = np.cumsum(f0 * 1.004 * vib) / SR
        s1 = 2.0 * (ph1 % 1.0) - 1.0
        s2 = 2.0 * (ph2 % 1.0) - 1.0
        L += lp(s1 * 0.6 + s2 * 0.4, 2100.0)
        R += lp(s2 * 0.6 + s1 * 0.4, 2100.0)
    env = np.minimum(1.0, t / attack) * np.minimum(1.0, (dur - t) / 0.18)
    return (np.column_stack([L, R]) * (env[:, None] * gain)).astype(np.float32)


def riser_sweep(dur=1.2, f_start=110.0, f_end=880.0):
    n = int(dur * SR)
    t = T(n)
    k = (t / dur) ** 2.2
    freq = f_start + (f_end - f_start) * k
    tone = np.sin(2 * np.pi * np.cumsum(freq) / SR) * 0.30
    air = bp(rng.standard_normal(n).astype(np.float32), 500.0, 5200.0) * 0.55
    cut = np.minimum(1.0, (dur - t) / 0.025)
    return ((tone + air) * k * cut).astype(np.float32)


def sub_dive(dur=0.75, f_start=92.0, f_end=28.0):
    n = int(dur * SR)
    t = T(n)
    freq = f_start * ((f_end / f_start) ** (t / dur))
    return (np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.minimum(1.0, t / 0.02) * np.exp(-t * 2.8)).astype(np.float32)


def sfx_whoosh(dur=0.35, up=True):
    n = int(dur * SR)
    t = T(n)
    noise = rng.standard_normal(n).astype(np.float32)
    lo = bp(noise, 240.0, 950.0)
    hi = bp(noise, 1400.0, 5600.0)
    k = np.linspace(0.0, 1.0, n, dtype=np.float32) if up else np.linspace(1.0, 0.0, n, dtype=np.float32)
    env = np.sin(np.pi * np.clip(t / dur, 0.0, 1.0)) ** 1.4
    return ((lo * (1.0 - k) + hi * k) * env * 1.45).astype(np.float32)


def sfx_clang(f0=540, dur=0.95):
    n = int(dur * SR)
    t = T(n)
    out = np.zeros(n, dtype=np.float32)
    for idx, (ratio, amp, dec) in enumerate([(1.0, 1.0, 5.5), (2.76, 0.68, 7.5), (5.4, 0.44, 11.0), (8.9, 0.28, 15.0), (1.52, 0.52, 6.5)]):
        out += amp * np.sin(2 * np.pi * f0 * ratio * t + idx * 0.7) * np.exp(-t * dec)
    ring_noise = hp(rng.standard_normal(n), 2400.0) * np.exp(-t * 50.0) * 0.80
    return (out * 0.48 + ring_noise + taiko_hit(82, dur, 0.70)[:n]).astype(np.float32)


def sfx_blade_slice(dur=0.58):
    n = int(dur * SR)
    t = T(n)
    freq = 3200.0 * np.exp(-t * 9.5) + 420.0
    zing = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 13.0) * 0.38
    cut = bp(rng.standard_normal(n), 1800.0, 8800.0) * np.exp(-t * 26.0) * 1.35
    return (zing + cut).astype(np.float32)


def sfx_juice_splat(dur=0.68):
    n = int(dur * SR)
    t = T(n)
    noise = rng.standard_normal(n).astype(np.float32)
    wet_mid = bp(noise, 420.0, 2300.0) * np.exp(-t * 11.5) * 1.15
    bubbles = np.zeros(n, dtype=np.float32)
    for _ in range(14):
        at = rng.uniform(0.02, 0.40)
        nb = int(0.05 * SR)
        tb = T(nb)
        f_b = rng.uniform(550.0, 1550.0) * (1.0 + 3.5 * tb * 8.0)
        b = np.sin(2 * np.pi * np.cumsum(f_b) / SR) * np.exp(-tb * 45.0) * 0.22
        i0 = int(at * SR)
        c = min(len(bubbles) - i0, nb)
        if c > 0:
            bubbles[i0 : i0 + c] += b[:c]
    return (wet_mid + bubbles + taiko_hit(90, dur, 0.42)[:n]).astype(np.float32)


def sfx_sparks(dur=0.62):
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)
    for _ in range(20):
        at = rng.uniform(0.0, 0.34)
        nc = int(0.03 * SR)
        tc = T(nc)
        pop = hp(rng.standard_normal(nc), 3200.0) * np.exp(-tc * 155.0) * rng.uniform(0.4, 0.95)
        pop += np.sin(2 * np.pi * rng.uniform(2200, 4900) * tc) * np.exp(-tc * 115.0) * 0.3
        i0 = int(at * SR)
        c = min(n - i0, nc)
        if c > 0:
            out[i0 : i0 + c] += pop[:c]
    return out


def sfx_bird_chirp():
    n = int(0.28 * SR)
    out = np.zeros(n, dtype=np.float32)
    for start, dur_n, f_base in [(0.0, 0.08, 3400.0), (0.11, 0.12, 3900.0)]:
        m = int(dur_n * SR)
        tm = T(m)
        fr = f_base + 950.0 * np.sin(2 * np.pi * 24.0 * tm)
        note = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.sin(np.pi * tm / dur_n) ** 1.3 * 0.15
        i0 = int(start * SR)
        out[i0 : i0 + m] += note
    return out


def sfx_donkey_snort():
    n = int(0.48 * SR)
    t = T(n)
    p1 = (np.sin(2 * np.pi * (420.0 + 180.0 * np.sin(np.pi * t / 0.18)) * t)
          + 0.4 * np.sin(2 * np.pi * 840.0 * t)) * np.exp(-np.abs(t - 0.10) * 18.0)
    p2 = (np.sin(2 * np.pi * (290.0 - 70.0 * t) * t)
          + 0.45 * np.sin(2 * np.pi * 580.0 * t)) * np.exp(-np.abs(t - 0.31) * 14.0)
    return bp(p1 + p2, 260.0, 2200.0).astype(np.float32) * 0.25


def build_epic_score_and_sfx():
    # --- 1) Epic 4-Face Intro Bumper SFX (0.00..2.80 s) ---
    intro_raw = np.zeros((N_INTRO, 2), dtype=np.float32)
    place_stereo(intro_raw, taiko_hit(66, 0.45, 0.85), 0.00, gain=0.90, pan=0.0)
    place_stereo(intro_raw, brass_braaam((146.83, 220.0), 0.48, 0.03), 0.00, gain=0.45)
    place_stereo(intro_raw, sfx_whoosh(0.24, up=True), 0.00, gain=0.42, pan=-0.2)

    place_stereo(intro_raw, taiko_hit(54, 0.48, 0.92), 0.45, gain=0.95, pan=0.0)
    place_stereo(intro_raw, brass_braaam((73.42, 110.0), 0.55, 0.03), 0.45, gain=0.52)
    place_stereo(intro_raw, sfx_clang(720, 0.32) * 0.35, 0.45, gain=0.46, pan=0.22)

    place_stereo(intro_raw, taiko_hit(62, 0.45, 0.86), 0.90, gain=0.88, pan=0.0)
    place_stereo(intro_raw, war_snare(0.18, 0.72), 0.90, gain=0.72, pan=-0.25)
    place_stereo(intro_raw, sfx_whoosh(0.22, up=False), 0.90, gain=0.42, pan=-0.2)

    place_stereo(intro_raw, sfx_blade_slice(0.32), 1.35, gain=0.58, pan=0.18)
    place_stereo(intro_raw, taiko_hit(48, 0.60, 0.98), 1.35, gain=0.95, pan=0.0)
    place_stereo(intro_raw, brass_braaam((58.27, 87.31, 146.83), 0.72, 0.02), 1.35, gain=0.55)

    place_stereo(intro_raw, sub_dive(0.55, 76.0, 26.0), 1.80, gain=0.65, pan=0.0)
    intro_wet = stereo_reverb(intro_raw, wet=0.28, decay_sec=0.55)[:N_INTRO]
    fi0, fi1 = int(2.12 * SR), int(2.34 * SR)
    intro_wet[fi0:fi1] *= np.linspace(1.0, 0.0, fi1 - fi0, dtype=np.float32)[:, None]
    intro_wet[fi1:] = 0.0

    # --- 2) Full Epic Trailer Music + SFX Score + Garden Ambience (2.80..20.80 s) ---
    score = np.zeros((N_TOTAL, 2), dtype=np.float32)
    sfx_bus = np.zeros((N_TOTAL, 2), dtype=np.float32)
    amb_bus = np.zeros((N_TOTAL, 2), dtype=np.float32)

    # Epic D-minor chord progression across the 18 s reel: Dm -> Bb -> C -> Dm -> Gm -> Dm
    chords = [
        (2.80, 2.85, (146.83, 220.00, 293.66, 349.23), 0.24),  # Dm opening march
        (5.60, 3.05, (116.54, 174.61, 233.08, 293.66), 0.28),  # Bb army charge
        (8.85, 3.15, (130.81, 196.00, 261.63, 329.63), 0.26),  # C duel tension
        (12.00, 3.00, (146.83, 220.00, 293.66, 349.23), 0.28), # Dm flank ambush
        (15.05, 2.95, (98.00, 146.83, 196.00, 233.08), 0.24),  # Gm bullet-time drama
        (18.00, 2.80, (146.83, 220.00, 293.66, 440.00), 0.34), # Dm heroic victory rally
    ]
    for c_t, c_d, freqs, c_g in chords:
        place_stereo(score, epic_strings(freqs, c_d, attack=0.28, gain=c_g), c_t, gain=1.0)

    # Low epic taiko & war-drum ostinato (126 BPM = 0.476 s per beat)
    beat = 60.0 / 126.0
    t_d = 2.84
    b_idx = 0
    while t_d < 20.55:
        # Pause percussion slightly during slow-mo suspense cuts (8.60..9.00 and 15.80..16.70)
        in_suspense = (8.55 <= t_d <= 9.00) or (15.85 <= t_d <= 16.70)
        if not in_suspense:
            if b_idx % 2 == 0:
                place_stereo(score, taiko_hit(54, 0.45, 0.85), t_d, gain=0.62, pan=0.0)
            else:
                place_stereo(score, taiko_hit(74, 0.28, 0.60), t_d, gain=0.45, pan=(-0.3 if b_idx % 4 == 1 else 0.3))
                place_stereo(score, war_snare(0.18, 0.55), t_d, gain=0.38, pan=(0.25 if b_idx % 4 == 1 else -0.25))
            # Driving double-time 8th-note rolls in intense charge/rally sections
            if (5.60 <= t_d <= 8.35) or (18.00 <= t_d <= 20.30):
                place_stereo(score, war_snare(0.14, 0.45), t_d + beat * 0.5, gain=0.34, pan=-0.2)
        t_d += beat
        b_idx += 1

    # Major cinematic trailer risers & BRAAAM hits on key edits/impacts
    place_stereo(score, riser_sweep(1.15, 110.0, 760.0), 7.45, gain=0.45)
    place_stereo(score, sub_dive(0.65, 88.0, 28.0), 8.62, gain=0.68)  # Fade-to-black drop

    place_stereo(score, sub_dive(0.65, 84.0, 30.0), 9.95, gain=0.62)  # Slow-mo entry
    place_stereo(score, brass_braaam((73.42, 110.0, 146.83), 1.40, 0.03), 10.58, gain=0.62)
    place_stereo(score, taiko_hit(48, 0.68, 1.0), 10.58, gain=0.88)

    place_stereo(score, brass_braaam((87.31, 130.81), 0.95, 0.03), 13.25, gain=0.44)
    place_stereo(score, riser_sweep(0.88, 130.0, 920.0), 15.84, gain=0.52)
    place_stereo(score, brass_braaam((73.42, 110.0, 146.83, 220.0), 1.50, 0.025), 16.76, gain=0.65)
    place_stereo(score, taiko_hit(46, 0.75, 1.0), 16.76, gain=0.92)

    # Heroic final trailer sting ("Fruit Wars!")
    place_stereo(score, brass_braaam((73.42, 146.83, 220.0, 293.66), 1.05, 0.03), 20.15, gain=0.55)
    place_stereo(score, taiko_hit(48, 0.70, 0.95), 20.15, gain=0.82)
    score = stereo_reverb(score, wet=0.28, decay_sec=0.9)[:N_TOTAL]

    # --- 3) Arena-Aware Garden Environment Soundscape (2.80..20.80 s) ---
    n_main = N_TOTAL - N_INTRO
    t_main = T(n_main)
    breeze_l = bp(rng.standard_normal(n_main).astype(np.float32), 260.0, 1250.0) * (0.55 + 0.45 * np.sin(2 * np.pi * t_main / 3.8)) * 0.14
    breeze_r = bp(rng.standard_normal(n_main).astype(np.float32), 260.0, 1250.0) * (0.55 + 0.45 * np.cos(2 * np.pi * t_main / 4.1)) * 0.14
    amb_bus[N_INTRO:] += np.column_stack([breeze_l, breeze_r]).astype(np.float32)

    for t0, t1, p_w, p_b in [(2.85, 5.55, -0.45, 0.55), (12.05, 14.95, -0.50, 0.45)]:
        m = int((t1 - t0) * SR)
        tm = T(m)
        env = np.minimum(1.0, tm / 0.25) * np.minimum(1.0, (t1 - t0 - tm) / 0.25)
        water = bp(rng.standard_normal(m).astype(np.float32), 700.0, 2600.0) * (0.4 + 0.6 * np.sin(2 * np.pi * tm * 4.2) ** 2) * 0.12
        buzz = (np.sin(2 * np.pi * 195.0 * tm) * 0.5 + np.sin(2 * np.pi * 390.0 * tm) * 0.35 + bp(rng.standard_normal(m), 350.0, 950.0) * 0.25) * 0.06
        place_stereo(amb_bus, water * env, t0, gain=1.0, pan=p_w)
        place_stereo(amb_bus, buzz * env, t0, gain=1.0, pan=p_b)

    for bt, bpan in [(3.45, -0.55), (5.05, 0.50), (6.95, -0.45), (12.65, -0.55), (19.45, 0.48)]:
        place_stereo(amb_bus, sfx_bird_chirp(), bt, gain=0.60, pan=bpan)

    # --- 4) Sharp Frame-Synced Combat & Character Foley ---
    for k in range(12):
        place_stereo(sfx_bus, taiko_hit(120 + (k % 3) * 14, 0.09, 0.35), 2.86 + k * 0.22, gain=0.45, pan=(-0.35 if k % 2 == 0 else 0.35))
    for k in range(16):
        place_stereo(sfx_bus, taiko_hit(135 + (k % 4) * 12, 0.09, 0.40), 5.65 + k * 0.185, gain=0.52, pan=(-0.45 if k % 2 == 0 else 0.45))

    place_stereo(sfx_bus, sfx_whoosh(0.48, up=True), 9.15, gain=0.65, pan=-0.3)
    place_stereo(sfx_bus, sfx_clang(540, 0.95), 10.58, gain=0.95, pan=0.08)
    place_stereo(sfx_bus, sfx_sparks(0.62), 10.60, gain=0.85, pan=0.05)
    place_stereo(sfx_bus, sfx_juice_splat(0.58), 10.61, gain=0.72, pan=0.12)

    place_stereo(sfx_bus, sfx_whoosh(0.32, up=True), 12.50, gain=0.55, pan=-0.4)
    place_stereo(sfx_bus, sfx_blade_slice(0.24), 12.75, gain=0.50, pan=0.45)
    place_stereo(sfx_bus, sfx_clang(1280, 0.35) * 0.48, 13.26, gain=0.65, pan=0.15)
    place_stereo(sfx_bus, sfx_juice_splat(0.60), 13.27, gain=0.78, pan=0.0)
    place_stereo(sfx_bus, sfx_donkey_snort(), 13.85, gain=0.72, pan=0.35)

    place_stereo(sfx_bus, sfx_whoosh(0.52, up=True), 15.85, gain=0.72, pan=-0.2)
    place_stereo(sfx_bus, sfx_blade_slice(0.58), 16.72, gain=0.98, pan=0.05)
    place_stereo(sfx_bus, sfx_sparks(0.58), 16.77, gain=0.82, pan=0.08)
    place_stereo(sfx_bus, sfx_juice_splat(0.68), 16.78, gain=0.92, pan=0.05)
    place_stereo(sfx_bus, taiko_hit(108, 0.22, 0.55), 17.36, gain=0.65, pan=-0.3)
    place_stereo(sfx_bus, taiko_hit(100, 0.22, 0.55), 17.54, gain=0.65, pan=0.35)

    sfx_bus = stereo_reverb(sfx_bus, wet=0.18, decay_sec=0.6)[:N_TOTAL]
    return intro_wet, score, amb_bus, sfx_bus


def main():
    cast, mix = load_audio_config()
    kokoro = init_kokoro()

    if "--demo-cast" in sys.argv:
        synthesize_cast_demo(kokoro, cast)

    print("Synthesizing epic multi-speaker voiceover...")
    vo = synthesize_voice_track(kokoro, cast)

    print("Synthesizing epic trailer score, war drums, brass BRAAAM, ambience & SFX...")
    intro_sfx, score, amb_bus, sfx_bus = build_epic_score_and_sfx()

    # Smooth vocal RMS envelope -> duck music clearly under voice while preserving sharp SFX impacts
    mono_vo = np.mean(np.abs(vo), axis=1)
    win = int(0.07 * SR)
    env_vo = np.convolve(mono_vo, np.ones(win, dtype=np.float32) / win, mode="same")
    duck = np.clip(env_vo / float(mix["duckThreshold"]), 0.0, 1.0)
    duck_score = (1.0 - float(mix["duckMusic"]) * duck)[:, None]
    duck_amb = (1.0 - float(mix["duckAmbience"]) * duck)[:, None]
    duck_sfx = (1.0 - float(mix["duckSfx"]) * duck)[:, None]

    main_mix_full = (
        vo * float(mix["voiceGain"])
        + score * float(mix["musicGain"]) * duck_score
        + amb_bus * float(mix["ambienceGain"]) * duck_amb
        + sfx_bus * float(mix["sfxGain"]) * duck_sfx
    )
    final_mix = np.zeros((N_TOTAL, 2), dtype=np.float32)
    final_mix[:N_INTRO] = intro_sfx * 0.92
    final_mix[N_INTRO:] = main_mix_full[N_INTRO:]

    # Smooth fade-in on Story beat & pure silence on black tail [2.34..2.80 s]
    final_mix = np.tanh(final_mix * 1.08) / np.tanh(1.08)
    final_mix = np.clip(final_mix, -0.96, 0.96).astype(np.float32)
    final_mix[int(2.34 * SR) : N_INTRO] = 0.0

    # Fade out very end 0.08 s cleanly
    end_f = int(0.08 * SR)
    final_mix[-end_f:] *= np.linspace(1.0, 0.0, end_f, dtype=np.float32)[:, None]

    audio_dir = ROOT / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    intro_wav = audio_dir / "intro_sfx.wav"
    main_wav = audio_dir / "main_mix.wav"
    final_wav = audio_dir / "final_mix.wav"
    m4a_out = ROOT / "audio.m4a"

    sf.write(str(intro_wav), np.clip(np.tanh(intro_sfx * 0.92), -0.95, 0.95).astype(np.float32), SR)
    sf.write(str(main_wav), final_mix[N_INTRO:], SR)
    sf.write(str(final_wav), final_mix, SR)

    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(main_wav), "-c:a", "aac", "-b:a", str(mix.get("aacBitrate", "192k")), str(m4a_out)],
        check=True,
    )
    print(f"Wrote epic mix -> {intro_wav}, {main_wav}, {final_wav}, {m4a_out}")


if __name__ == "__main__":
    main()
