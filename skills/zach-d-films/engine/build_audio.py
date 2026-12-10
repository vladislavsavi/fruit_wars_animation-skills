"""Generate studio-quality English Kokoro TTS voiceover, arena-aware stereo
garden ambience, and frame-synced action + intro SFX for Fruit Wars.

Usage (from project folder):
  <kit>\\.venv\\Scripts\\python.exe build_audio.py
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


def find_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    for c in WIN_FFMPEG_CANDIDATES:
        if os.path.exists(c):
            return c
    # Scan WinGet Gyan.FFmpeg package dir if PATH wasn't inherited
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
        Path.home() / ".gemini" / "config" / "plugins" / "animation-skills" / "kit" / "models",
    ]
    for d in candidates:
        if (d / "kokoro-v1.0.onnx").exists() and (d / "voices-v1.0.bin").exists():
            return d
    raise FileNotFoundError(f"Kokoro models not found in any of: {candidates}")


# ---------------- DSP Helpers ----------------
rng = np.random.default_rng(42)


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
    """Constant-power pan in [-1, 1] -> (N, 2) stereo."""
    p = np.clip(pan, -1.0, 1.0)
    angle = (p + 1.0) * (np.pi * 0.25)
    L = mono * np.cos(angle)
    R = mono * np.sin(angle)
    return np.column_stack([L, R]).astype(np.float32)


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


# ---------------- Kokoro English Voiceover ----------------
def synthesize_voice_track():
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
    kokoro = Kokoro(
        str(models_dir / "kokoro-v1.0.onnx"),
        str(models_dir / "voices-v1.0.bin"),
        espeak_config=espeak,
    )

    script_path = ROOT / "script.json"
    with open(script_path, encoding="utf-8") as f:
        lines = json.load(f)

    out_dir = ROOT / "audio" / "vo_lines"
    out_dir.mkdir(parents=True, exist_ok=True)

    # Exact shot start offsets (+2.80 s intro offset) and available spoken windows
    windows = [
        (2.84, 2.70),  # Shot 1: 2.80..5.60 s
        (5.66, 2.92),  # Shot 2: 5.60..8.80 s
        (8.90, 2.98),  # Shot 3: 8.80..12.00 s
        (12.10, 2.78), # Shot 4: 12.00..15.00 s
        (15.08, 2.80), # Shot 5: 15.00..18.00 s
        (18.08, 2.60), # Shot 6: 18.00..20.80 s
    ]

    vo_track = np.zeros((N_TOTAL, 2), dtype=np.float32)
    meta = []

    for i, text in enumerate(lines):
        at_sec, max_win = windows[i]
        raw, sr_in = kokoro.create(text, voice="am_michael", speed=1.08, lang="en-us")
        # Trim leading/trailing silence
        nz = np.where(np.abs(raw) > 0.01)[0]
        if len(nz) > 0:
            raw = raw[max(0, nz[0] - int(0.02 * sr_in)) : min(len(raw), nz[-1] + int(0.04 * sr_in))]

        # Resample to 44100 Hz
        g = np.gcd(int(SR), int(sr_in))
        y = signal.resample_poly(raw, SR // g, sr_in // g).astype(np.float32)

        raw_wav = out_dir / f"line_{i:02d}_raw.wav"
        fit_wav = out_dir / f"line_{i:02d}.wav"
        sf.write(str(raw_wav), y, SR)

        dur = len(y) / SR
        if dur > max_win - 0.04:
            tempo = min(1.38, dur / (max_win - 0.05))
            subprocess.run(
                [FFMPEG, "-y", "-v", "error", "-i", str(raw_wav), "-af", f"atempo={tempo:.4f}", str(fit_wav)],
                check=True,
            )
            y, _ = sf.read(str(fit_wav), dtype="float32")
            dur = len(y) / SR
        else:
            sf.write(str(fit_wav), y, SR)

        # Broadcast vocal polish: HP 95 Hz, gentle 3.2 kHz clarity boost, smooth soft-knee compression
        y = hp(y, 95.0, 2)
        presence = bp(y, 2400.0, 4800.0, 2)
        y = y + presence * 0.24
        y = np.tanh(y * 1.35) / np.tanh(1.35)
        peak = float(np.max(np.abs(y))) + 1e-6
        y = y * (0.86 / peak)

        place_stereo(vo_track, y, at_sec, gain=1.0, pan=0.0)
        meta.append({"i": i, "at": at_sec, "dur": round(dur, 3), "end": round(at_sec + dur, 3), "text": text})
        print(f"  VO line {i}: at={at_sec:.2f}s dur={dur:.2f}s (win={max_win:.2f}s) | {text}")

    with open(ROOT / "audio" / "vo_meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    return vo_track


# ---------------- Procedural SFX & Garden Ambience ----------------
def sfx_thud(f0=75, dur=0.35, punch=1.0):
    n = int(dur * SR)
    t = T(n)
    freq = f0 * (1.0 + 1.8 * np.exp(-t * 32.0))
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 11.0)
    snap = lp(rng.standard_normal(n), 850.0) * np.exp(-t * 42.0) * 0.55
    return (body + snap).astype(np.float32) * punch


def sfx_whoosh(dur=0.35, up=True):
    n = int(dur * SR)
    t = T(n)
    noise = rng.standard_normal(n).astype(np.float32)
    lo = bp(noise, 240.0, 950.0)
    hi = bp(noise, 1400.0, 5200.0)
    k = np.linspace(0.0, 1.0, n, dtype=np.float32) if up else np.linspace(1.0, 0.0, n, dtype=np.float32)
    env = np.sin(np.pi * np.clip(t / dur, 0.0, 1.0)) ** 1.4
    return ((lo * (1.0 - k) + hi * k) * env * 1.4).astype(np.float32)


def sfx_clang(f0=540, dur=0.9):
    n = int(dur * SR)
    t = T(n)
    out = np.zeros(n, dtype=np.float32)
    for idx, (ratio, amp, dec) in enumerate([(1.0, 1.0, 6.0), (2.76, 0.65, 8.0), (5.4, 0.42, 12.0), (8.9, 0.25, 16.0), (1.52, 0.5, 7.0)]):
        out += amp * np.sin(2 * np.pi * f0 * ratio * t + idx * 0.7) * np.exp(-t * dec)
    ring_noise = hp(rng.standard_normal(n), 2400.0) * np.exp(-t * 55.0) * 0.75
    return (out * 0.45 + ring_noise + sfx_thud(85, dur, 0.75)[:n]).astype(np.float32)


def sfx_blade_slice(dur=0.55):
    n = int(dur * SR)
    t = T(n)
    freq = 2800.0 * np.exp(-t * 9.0) + 420.0
    zing = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 14.0) * 0.35
    cut = bp(rng.standard_normal(n), 1800.0, 8500.0) * np.exp(-t * 28.0) * 1.3
    return (zing + cut).astype(np.float32)


def sfx_juice_splat(dur=0.65):
    n = int(dur * SR)
    t = T(n)
    noise = rng.standard_normal(n).astype(np.float32)
    wet_mid = bp(noise, 450.0, 2200.0) * np.exp(-t * 12.0) * 1.1
    bubbles = np.zeros(n, dtype=np.float32)
    for k in range(12):
        at = rng.uniform(0.02, 0.38)
        dur_b = 0.05
        nb = int(dur_b * SR)
        tb = T(nb)
        f_b = rng.uniform(550.0, 1500.0) * (1.0 + 3.5 * tb * 8.0)
        b = np.sin(2 * np.pi * np.cumsum(f_b) / SR) * np.exp(-tb * 48.0) * 0.22
        i0 = int(at * SR)
        c = min(len(bubbles) - i0, nb)
        if c > 0:
            bubbles[i0 : i0 + c] += b[:c]
    return (wet_mid + bubbles + sfx_thud(95, dur, 0.45)[:n]).astype(np.float32)


def sfx_sparks(dur=0.6):
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)
    for _ in range(18):
        at = rng.uniform(0.0, 0.32)
        nc = int(0.03 * SR)
        tc = T(nc)
        pop = hp(rng.standard_normal(nc), 3200.0) * np.exp(-tc * 160.0) * rng.uniform(0.4, 0.9)
        pop += np.sin(2 * np.pi * rng.uniform(2200, 4800) * tc) * np.exp(-tc * 120.0) * 0.3
        i0 = int(at * SR)
        c = min(n - i0, nc)
        if c > 0:
            out[i0 : i0 + c] += pop[:c]
    return out


def sfx_bird_chirp():
    n = int(0.28 * SR)
    t = T(n)
    out = np.zeros(n, dtype=np.float32)
    for start, dur_n, f_base in [(0.0, 0.08, 3400.0), (0.11, 0.12, 3900.0)]:
        m = int(dur_n * SR)
        tm = T(m)
        fr = f_base + 950.0 * np.sin(2 * np.pi * 24.0 * tm)
        note = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.sin(np.pi * tm / dur_n) ** 1.3 * 0.16
        i0 = int(start * SR)
        out[i0 : i0 + m] += note
    return out


def sfx_donkey_snort():
    n = int(0.48 * SR)
    t = T(n)
    # Comedic soft two-pulse donkey "hee-haw" muted in the background
    p1 = (np.sin(2 * np.pi * (420.0 + 180.0 * np.sin(np.pi * t / 0.18)) * t)
          + 0.4 * np.sin(2 * np.pi * 840.0 * t)) * np.exp(-np.abs(t - 0.10) * 18.0)
    p2 = (np.sin(2 * np.pi * (290.0 - 70.0 * t) * t)
          + 0.45 * np.sin(2 * np.pi * 580.0 * t)) * np.exp(-np.abs(t - 0.31) * 14.0)
    raw = bp(p1 + p2, 260.0, 2200.0)
    return raw.astype(np.float32) * 0.25


def sfx_pluck(f, dur=0.45):
    n = int(dur * SR)
    p = max(2, int(SR / f))
    buf = rng.uniform(-1.0, 1.0, p).astype(np.float32)
    out = np.zeros(n, dtype=np.float32)
    for idx in range(n):
        j = idx % p
        out[idx] = buf[j]
        buf[j] = 0.5 * (buf[j] + buf[(j + 1) % p]) * 0.994
    t = T(n)
    return bp(out, 160.0, 3200.0) * np.exp(-t * 5.0)


def build_sfx_and_ambience():
    intro = np.zeros((N_INTRO, 2), dtype=np.float32)
    # 4-face macro swaps: Lemon (0.0), Apple (0.45), Pear (0.90), Plum (1.35), Dark (1.80..2.80)
    place_stereo(intro, sfx_thud(95, 0.28, 0.72), 0.00, gain=0.85, pan=0.0)
    place_stereo(intro, sfx_whoosh(0.24, up=True), 0.00, gain=0.42, pan=-0.15)
    place_stereo(intro, sfx_thud(78, 0.30, 0.80), 0.45, gain=0.88, pan=0.0)
    place_stereo(intro, sfx_clang(720, 0.30) * 0.35, 0.45, gain=0.45, pan=0.2)
    place_stereo(intro, sfx_thud(88, 0.28, 0.75), 0.90, gain=0.82, pan=0.0)
    place_stereo(intro, sfx_whoosh(0.22, up=False), 0.90, gain=0.38, pan=-0.2)
    place_stereo(intro, sfx_blade_slice(0.28), 1.35, gain=0.48, pan=0.15)
    place_stereo(intro, sfx_thud(62, 0.42, 0.90), 1.35, gain=0.90, pan=0.0)
    # Black screen sub drop decaying smoothly cleanly to silence before 2.25 s
    place_stereo(intro, sfx_thud(48, 0.42, 0.55), 1.80, gain=0.55, pan=0.0)
    fade_idx0, fade_idx1 = int(2.05 * SR), int(2.28 * SR)
    intro[fade_idx0:fade_idx1] *= np.linspace(1.0, 0.0, fade_idx1 - fade_idx0, dtype=np.float32)[:, None]
    intro[fade_idx1:] = 0.0

    # Full 20.80 s bed: intro at [0..2.80], main story SFX + arena ambience at [2.80..20.80]
    bed = np.zeros((N_TOTAL, 2), dtype=np.float32)
    bed[:N_INTRO] = intro

    # --- Arena-aware stereo garden ambience across 2.80..20.80 s ---
    n_main = N_TOTAL - N_INTRO
    noise_L = rng.standard_normal(n_main).astype(np.float32)
    noise_R = rng.standard_normal(n_main).astype(np.float32)
    t_main = T(n_main)
    # Soft garden breeze (low-passed + modulated)
    breeze_L = bp(noise_L, 260.0, 1200.0) * (0.55 + 0.45 * np.sin(2 * np.pi * t_main / 3.8)) * 0.14
    breeze_R = bp(noise_R, 260.0, 1200.0) * (0.55 + 0.45 * np.cos(2 * np.pi * t_main / 4.1)) * 0.14
    breeze = np.column_stack([breeze_L, breeze_R]).astype(np.float32)
    # Smooth 0.15 s fade-in at 2.80 s
    fi = int(0.15 * SR)
    breeze[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    bed[N_INTRO:] += breeze

    # Pond brook babble on Berry Meadow shots (2.80..5.60 s & 12.00..15.00 s)
    for t0, t1, pan_val in [(2.85, 5.55, -0.45), (12.05, 14.95, -0.5)]:
        m = int((t1 - t0) * SR)
        water = bp(rng.standard_normal(m).astype(np.float32), 700.0, 2600.0)
        water *= (0.4 + 0.6 * np.sin(2 * np.pi * T(m) * 4.2) ** 2) * 0.11
        env_w = np.minimum(1.0, T(m) / 0.25) * np.minimum(1.0, (t1 - t0 - T(m)) / 0.25)
        place_stereo(bed, water * env_w, t0, gain=1.0, pan=pan_val)

    # Subtle beehive buzz in Berry Meadow shots (beehive landmark)
    for t0, t1, pan_val in [(2.90, 5.50, 0.55), (12.10, 14.85, 0.45)]:
        m = int((t1 - t0) * SR)
        tm = T(m)
        buzz = (np.sin(2 * np.pi * 195.0 * tm) * 0.5 + np.sin(2 * np.pi * 390.0 * tm) * 0.35 + bp(rng.standard_normal(m), 350.0, 950.0) * 0.25)
        buzz *= (0.65 + 0.35 * np.sin(2 * np.pi * 6.5 * tm)) * 0.055
        env_b = np.minimum(1.0, tm / 0.25) * np.minimum(1.0, (t1 - t0 - tm) / 0.25)
        place_stereo(bed, buzz * env_b, t0, gain=1.0, pan=pan_val)

    # Periodic sunny garden bird chirps across outdoor shots
    for bt, bpan in [(3.45, -0.55), (5.05, 0.50), (6.95, -0.45), (8.20, 0.60), (12.65, -0.55), (19.45, 0.48)]:
        place_stereo(bed, sfx_bird_chirp(), bt, gain=0.55, pan=bpan)

    # --- Frame-synced Action & Combat SFX ---
    # Shot 1 (2.80..5.60): Marching armies
    for k in range(12):
        step_t = 2.86 + k * 0.22
        place_stereo(bed, sfx_thud(125 + (k % 3) * 14, 0.09, 0.35), step_t, gain=0.65, pan=(-0.35 if k % 2 == 0 else 0.35))

    # Shot 2 (5.60..8.80): Massive army charge + shield clack + black fade whoosh
    for k in range(16):
        step_t = 5.65 + k * 0.185
        place_stereo(bed, sfx_thud(140 + (k % 4) * 12, 0.09, 0.42), step_t, gain=0.72, pan=(-0.45 if k % 2 == 0 else 0.45))
    place_stereo(bed, sfx_whoosh(0.45, up=True), 7.80, gain=0.55, pan=0.0)
    place_stereo(bed, sfx_thud(90, 0.25, 0.65), 8.20, gain=0.70, pan=-0.25)
    place_stereo(bed, sfx_whoosh(0.38, up=False), 8.52, gain=0.55, pan=0.0)

    # Shot 3 (8.80..12.00): Lemon General leaps & heavy steel clash at 10.59 s
    place_stereo(bed, sfx_whoosh(0.48, up=True), 9.15, gain=0.62, pan=-0.3)
    place_stereo(bed, sfx_thud(58, 0.55, 0.70), 9.95, gain=0.60, pan=0.0)
    place_stereo(bed, sfx_clang(540, 0.95), 10.58, gain=0.95, pan=0.08)
    place_stereo(bed, sfx_sparks(0.60), 10.60, gain=0.82, pan=0.05)
    place_stereo(bed, sfx_juice_splat(0.55), 10.61, gain=0.68, pan=0.12)

    # Shot 4 (12.00..15.00): Pear & Plum flank ambush -> rake thwack + bottle clink + donkey cue
    place_stereo(bed, sfx_whoosh(0.32, up=True), 12.50, gain=0.50, pan=-0.4)
    place_stereo(bed, sfx_blade_slice(0.22), 12.75, gain=0.45, pan=0.45)
    place_stereo(bed, sfx_thud(82, 0.35, 0.85), 13.25, gain=0.88, pan=0.0)
    place_stereo(bed, sfx_clang(1280, 0.35) * 0.45, 13.26, gain=0.62, pan=0.15)
    place_stereo(bed, sfx_juice_splat(0.58), 13.27, gain=0.78, pan=0.0)
    place_stereo(bed, sfx_donkey_snort(), 13.85, gain=0.65, pan=0.35)

    # Shot 5 (15.00..18.00): Bullet-time clean axe slice at 16.76 s + halves hit ground
    place_stereo(bed, sfx_whoosh(0.52, up=True), 15.85, gain=0.70, pan=-0.2)
    place_stereo(bed, sfx_blade_slice(0.58), 16.72, gain=0.95, pan=0.05)
    place_stereo(bed, sfx_thud(64, 0.45, 0.90), 16.76, gain=0.92, pan=0.0)
    place_stereo(bed, sfx_sparks(0.55), 16.77, gain=0.78, pan=0.08)
    place_stereo(bed, sfx_juice_splat(0.70), 16.78, gain=0.90, pan=0.05)
    place_stereo(bed, sfx_thud(110, 0.20, 0.55), 17.36, gain=0.68, pan=-0.3)
    place_stereo(bed, sfx_thud(102, 0.22, 0.55), 17.54, gain=0.68, pan=0.35)

    # Shot 6 (18.00..20.80): Heroic 4-legion rally drums + plucked cadence
    notes = [293.66, 349.23, 440.00, 392.00, 440.00, 523.25, 587.33]
    for idx, freq in enumerate(notes):
        at = 18.08 + idx * 0.34
        if at < 20.55:
            place_stereo(bed, sfx_pluck(freq, 0.50), at, gain=0.28, pan=(-0.25 if idx % 2 == 0 else 0.25))
            place_stereo(bed, sfx_thud(92, 0.18, 0.50), at, gain=0.55, pan=0.0)
    place_stereo(bed, sfx_clang(440, 0.65) * 0.45 + sfx_thud(62, 0.65, 0.85), 20.42, gain=0.72, pan=0.0)

    return intro, bed


def main():
    print("Synthesizing Kokoro English voiceover...")
    vo = synthesize_voice_track()

    print("Synthesizing intro SFX, arena ambience, and combat SFX...")
    intro_sfx, bed = build_sfx_and_ambience()

    # Smooth vocal RMS envelope -> auto-duck background ambience & SFX under speech (-7.5 dB)
    mono_vo = np.mean(np.abs(vo), axis=1)
    win = int(0.06 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    env_vo = np.convolve(mono_vo, kernel, mode="same")
    duck_amount = np.clip(env_vo / 0.06, 0.0, 1.0)
    duck_gain = (1.0 - 0.58 * duck_amount)[:, None]

    # Do not duck sharp impact SFX transients too hard; duck bed cleanly where VO speaks
    final_mix = vo * 1.12 + bed * duck_gain * 0.82
    final_mix = np.tanh(final_mix * 1.05) / np.tanh(1.05)
    final_mix = np.clip(final_mix, -0.96, 0.96).astype(np.float32)

    # Ensure pure silence in dark bumper window tail [2.28..2.80 s]
    i_sil0, i_sil1 = int(2.28 * SR), N_INTRO
    final_mix[i_sil0:i_sil1] = 0.0

    # Master outputs
    audio_dir = ROOT / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    intro_wav = audio_dir / "intro_sfx.wav"
    main_wav = audio_dir / "main_mix.wav"
    final_wav = audio_dir / "final_mix.wav"
    m4a_out = ROOT / "audio.m4a"

    intro_out = np.clip(np.tanh(intro_sfx * 0.92), -0.95, 0.95).astype(np.float32)
    main_out = final_mix[N_INTRO:]

    sf.write(str(intro_wav), intro_out, SR)
    sf.write(str(main_wav), main_out, SR)
    sf.write(str(final_wav), final_mix, SR)

    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(main_wav), "-c:a", "aac", "-b:a", "192k", str(m4a_out)],
        check=True,
    )
    print(f"Wrote {intro_wav}, {main_wav}, {final_wav}, {m4a_out}")


if __name__ == "__main__":
    main()
