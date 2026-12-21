import gc
import subprocess
import sys
import wave
from pathlib import Path
import numpy as np

# Usage:
#   Full cloud encode:  python3 encode_gh.py <frames_dir> <vo.mp3> <duration_s> <out.mp4>
#   Audio-only remux:   python3 encode_gh.py --remux <in.mp4> <vo.mp3> <duration_s> <out.mp4>

SR = 48000
rng = np.random.default_rng(7)
t_ = lambda n: np.arange(n, dtype=np.float64) / SR


def env(n, a=0.005, r=0.2, curve=4):
    e = np.ones(n)
    na = max(1, int(a * SR))
    e[:na] = np.linspace(0, 1, na)
    tt = np.arange(n) / SR
    return e * np.exp(-tt * curve / max(r, 1e-3))


def lpf(x, cutoff):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x))


def hpf(x, cutoff):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (cutoff / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X, len(x))


def bpf(x, lo, hi):
    return hpf(lpf(x, hi), lo)


def noise(n):
    return rng.standard_normal(n)


def norm(x, peak=1.0):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak


# ---------------- Claude Kunwarinomics SFX Library ----------------
def whoosh(dur=0.45, up=True):
    n = int(dur * SR)
    x = noise(n)
    fc = np.linspace(400, 4000, n) if up else np.linspace(4000, 400, n)
    out = np.zeros(n)
    seg = 2048
    for i in range(0, n, seg):
        sl = x[i : i + seg]
        out[i : i + len(sl)] = bpf(sl, fc[i] * 0.5, fc[i] * 1.6)[: len(sl)]
    e = np.sin(np.linspace(0, np.pi, n)) ** 1.5
    return norm(out * e, 0.5)


def pop(f=900):
    n = int(0.09 * SR)
    tt = t_(n)
    return norm(np.sin(2 * np.pi * (f + 1400 * np.exp(-tt * 60)) * tt) * env(n, 0.001, 0.05, 6), 0.5)


def ding(f=1318.5, dur=0.9):
    n = int(dur * SR)
    tt = t_(n)
    x = sum(a * np.sin(2 * np.pi * f * m * tt) * np.exp(-tt * (3 + m * 2)) for a, m in [(1, 1), (0.4, 2.76), (0.2, 5.4)])
    return norm(x, 0.45)


def notif():
    a = ding(1568, 0.5)
    b = ding(2093, 0.7)
    x = np.zeros(int(0.85 * SR))
    x[: len(a)] += a
    x[int(0.12 * SR) : int(0.12 * SR) + len(b)] += b
    return norm(x, 0.5)


def thud(f=70, dur=0.35):
    n = int(dur * SR)
    tt = t_(n)
    x = np.sin(2 * np.pi * (f + 90 * np.exp(-tt * 25)) * tt) * env(n, 0.001, dur, 5) + lpf(noise(n), 900) * env(n, 0.001, 0.08, 8) * 0.6
    return norm(x, 0.8)


def boom():
    n = int(1.6 * SR)
    tt = t_(n)
    x = np.sin(2 * np.pi * (45 + 60 * np.exp(-tt * 6)) * tt) * env(n, 0.002, 1.6, 2.5) + lpf(noise(n), 400) * env(n, 0.001, 0.5, 4) * 0.8
    return norm(x, 0.9)


def splash(dur=0.85):
    n = int(dur * SR)
    tt = t_(n)
    x = bpf(noise(n), 250, 2600) * (np.minimum(1.0, tt / 0.03) * np.exp(-tt * 3.8))
    return norm(x, 0.65)


def shimmer(dur=1.2):
    n = int(dur * SR)
    x = np.zeros(n)
    for _ in range(22):
        st = int(rng.uniform(0, dur * 0.72) * SR)
        f = rng.choice([2093, 2349, 2637, 3136, 3520, 4186])
        b = ding(f, 0.45) * 0.4
        x[st : st + len(b)] += b[: n - st]
    return norm(x * np.sin(np.linspace(0, np.pi, n)) ** 0.5, 0.45)


# ---------------- Claude Kunwarinomics Multi-Instrument Music Engine ----------------
def mtof(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def piano(f, dur, vel=1.0):
    n = int((dur + 1.0) * SR)
    tt = t_(n)
    x = np.zeros(n)
    for k in range(1, 8):
        fk = f * k * (1 + 0.0004 * k * k)
        x += (1 / k ** 1.25) * np.sin(2 * np.pi * fk * tt) * np.exp(-tt * (1.1 + 0.55 * k))
    rel = np.ones(n)
    r0 = int(dur * SR)
    rel[r0:] = np.exp(-np.arange(n - r0) / SR * 6)
    x = x * rel * (1 - np.exp(-tt * 400))
    return x * vel * 0.32


def pluck(f, dur, vel=1.0, bright=1.0):
    n = int((dur + 0.35) * SR)
    tt = t_(n)
    x = np.zeros(n)
    for k in range(1, 9):
        x += (1 / k ** (1.6 - 0.4 * bright)) * np.sin(2 * np.pi * f * k * tt) * np.exp(-tt * (4 + 3.2 * k))
    return x * (1 - np.exp(-tt * 900)) * vel * 0.30


def bass(f, dur, vel=1.0):
    n = int((dur + 0.12) * SR)
    tt = t_(n)
    x = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * 2 * f * tt) + 0.12 * np.sin(2 * np.pi * 3 * f * tt)
    e = np.minimum(1, tt / 0.01) * np.exp(-tt * 1.6)
    e[int(dur * SR) :] *= np.exp(-np.arange(n - int(dur * SR)) / SR * 30)
    return x * e * vel * 0.42


def pad(freqs, dur, vel=1.0, att=0.7, bright=1800):
    n = int((dur + 0.8) * SR)
    tt = t_(n)
    x = np.zeros(n)
    for f in freqs:
        for det in (-0.11, 0.0, 0.10):
            fd = f * 2 ** (det / 12)
            for k in range(1, 6):
                x += (1 / k) * np.sin(2 * np.pi * fd * k * tt + rng.uniform(0, 6.28)) * (0.65 if k > 1 else 1.0)
    x = lpf(x, bright)
    e = np.minimum(1, tt / att)
    r0 = int(dur * SR)
    e[r0:] *= np.exp(-np.arange(n - r0) / SR * 2.5)
    return x * e * vel * 0.032


def glock(f, vel=1.0):
    return ding(f, 1.1) * vel * 0.48


def kick(vel=1.0):
    n = int(0.38 * SR)
    tt = t_(n)
    return np.sin(2 * np.pi * (48 + 110 * np.exp(-tt * 30)) * tt) * env(n, 0.001, 0.38, 7) * vel * 0.85


def snare(vel=1.0):
    n = int(0.20 * SR)
    return (bpf(noise(n), 1200, 7000) * env(n, 0.001, 0.14, 8) * 0.6 + np.sin(2 * np.pi * 190 * t_(n)) * env(n, 0.001, 0.08, 10) * 0.4) * vel * 0.5


def clap(vel=1.0):
    n = int(0.16 * SR)
    c = bpf(noise(n), 900, 5000)
    e = env(n, 0.001, 0.11, 9)
    e[: int(0.012 * SR)] *= 0.6
    return c * e * vel * 0.45


def hat(vel=1.0):
    n = int(0.05 * SR)
    return hpf(noise(n), 7000) * env(n, 0.0005, 0.03, 6) * vel * 0.22


def shaker(vel=1.0):
    n = int(0.08 * SR)
    return bpf(noise(n), 4000, 10000) * np.sin(np.linspace(0, np.pi, n)) ** 2 * vel * 0.15


CH = {"C": [60, 64, 67], "G": [55, 59, 62], "Am": [57, 60, 64], "F": [53, 57, 60], "Em": [52, 55, 59], "Dm": [50, 53, 57]}
ROOT = {"C": 48, "G": 43, "Am": 45, "F": 41, "Em": 40, "Dm": 38}


def build_score_and_mix(vo_path: Path, duration_s: float, out_mix_wav: Path):
    N = int(duration_s * SR)
    MUS = np.zeros((N, 2), dtype=np.float32)
    SFX = np.zeros((N, 2), dtype=np.float32)

    def add_to(buf, x, t0, pan=0.0, g=1.0):
        i = int(t0 * SR)
        M = len(buf)
        if i >= M or i + len(x) <= 0:
            return
        if i < 0:
            x = x[-i:]
            i = 0
        x = x[: M - i] * g
        buf[i : i + len(x), 0] += x * np.sqrt(0.5 * (1 - pan)) * 1.41
        buf[i : i + len(x), 1] += x * np.sqrt(0.5 * (1 + pan)) * 1.41

    def section(t0, t1, bpm, prog, style, fade_in=0.5, fade_out=0.7, gain=1.0):
        t0 = max(0.0, t0)
        t1 = min(duration_s, t1)
        if t1 <= t0 + 0.2:
            return
        beat = 60.0 / bpm
        bar = beat * 4.0
        nb = int(np.ceil((t1 - t0) / bar))
        seg = np.zeros((int((t1 - t0 + 3.0) * SR), 2), dtype=np.float32)
        melody = [
            (76, 0, 0.5), (79, 0.5, 0.5), (81, 1, 1), (79, 2, 1), (76, 3, 1),
            (74, 4, 0.5), (72, 4.5, 0.5), (74, 5, 1), (76, 6, 2),
            (76, 8, 0.5), (79, 8.5, 0.5), (81, 9, 1), (84, 10, 1), (83, 11, 1),
            (81, 12, 0.5), (79, 12.5, 0.5), (79, 13, 3),
        ]
        # Pre-render percussion hits once per section for speed!
        k_lo, k_hi = kick(0.55), kick(0.75)
        sn_lo, ht_lo, cl_hi, sh_hi = snare(0.35), hat(0.6), clap(0.75), shaker(0.9)

        for b in range(nb):
            tb = b * bar
            c = prog[b % len(prog)]
            notes = CH[c]
            r = ROOT[c]
            if style == "mystery":
                for i in range(8):
                    add_to(seg, pluck(mtof(notes[[0, 2, 1, 2, 0, 2, 1, 2][i]] + 12), beat * 0.4, 0.8, 0.7), tb + i * beat / 2, pan=-0.3 + 0.6 * (i % 2))
                add_to(seg, bass(mtof(r), beat * 1.8, 0.8), tb)
                add_to(seg, bass(mtof(r), beat * 1.8, 0.7), tb + 2 * beat)
                for i in range(4):
                    add_to(seg, k_lo if i % 2 == 0 else sn_lo, tb + i * beat)
                    add_to(seg, ht_lo, tb + i * beat + beat / 2)
            elif style == "bouncy":
                for i in range(8):
                    if i % 2 == 1:
                        for k, m in enumerate(notes):
                            add_to(seg, pluck(mtof(m + 12), beat * 0.3, 0.55, 1.2), tb + i * beat / 2 + k * 0.012, pan=0.25)
                for i, off in enumerate([0, 1.5, 2, 3.5]):
                    add_to(seg, bass(mtof(r + (7 if i == 3 else 0)), beat * 0.7, 0.85), tb + off * beat)
                for i in range(4):
                    add_to(seg, k_hi, tb + i * beat)
                    add_to(seg, ht_lo, tb + i * beat + beat / 2)
                add_to(seg, cl_hi, tb + beat)
                add_to(seg, cl_hi, tb + 3 * beat)
                if b % 4 == 0 and (b // 4) % 2 == 0:
                    for m, st, _ in melody:
                        add_to(seg, glock(mtof(m + 12), 0.45), tb + st * beat, pan=-0.2)
            elif style == "dark":
                add_to(seg, pad([mtof(m) for m in notes], bar, 0.8, 0.6, 1400), tb)
                for i in range(8):
                    add_to(seg, pluck(mtof(notes[i % 3] + 12), beat * 0.35, 0.38, 0.55), tb + i * beat / 2, pan=0.3)
                add_to(seg, kick(0.38), tb)
                add_to(seg, kick(0.32), tb + 2 * beat)
                add_to(seg, bass(mtof(r), bar * 0.9, 0.55), tb)
            elif style == "piano":
                arp = [notes[0], notes[1], notes[2], notes[1] + 12, notes[2] + 12, notes[1] + 12, notes[2], notes[1]]
                for i, m in enumerate(arp):
                    add_to(seg, piano(mtof(m), beat * 0.9, 0.55 + 0.1 * (i == 0)), tb + i * beat / 2, pan=-0.15 + 0.3 * (i % 2))
                add_to(seg, piano(mtof(r), bar * 0.95, 0.5), tb)
                add_to(seg, pad([mtof(m) for m in notes], bar, 0.55, 1.0, 1600), tb)
            elif style == "swell":
                arp = [notes[0], notes[1], notes[2], notes[1] + 12] * 2
                for i, m in enumerate(arp):
                    add_to(seg, piano(mtof(m + 12), beat * 0.9, 0.52), tb + i * beat / 2, pan=0.2 * (-1) ** i)
                add_to(seg, piano(mtof(r), bar, 0.6), tb)
                add_to(seg, pad([mtof(m) for m in notes] + [mtof(notes[0] + 12)], bar, 0.9, 1.5, 2400), tb)
                add_to(seg, bass(mtof(r), bar * 0.9, 0.5), tb)
                for i in range(4):
                    add_to(seg, kick(0.45), tb + i * beat)
            elif style == "hope":
                for i, m in enumerate([notes[0], notes[2], notes[1] + 12, notes[2]] * 2):
                    add_to(seg, piano(mtof(m + 12), beat * 0.8, 0.5), tb + i * beat / 2)
                add_to(seg, piano(mtof(r), bar, 0.55), tb)
                add_to(seg, pad([mtof(m) for m in notes], bar, 0.5, 1.0, 1800), tb)
                for i in range(8):
                    add_to(seg, sh_hi, tb + i * beat / 2)
                add_to(seg, kick(0.45), tb)
                add_to(seg, kick(0.40), tb + 2.5 * beat)
                add_to(seg, snare(0.25), tb + beat * 2)
            elif style == "finale":
                for i, m in enumerate([notes[0], notes[1], notes[2], notes[1] + 12] * 2):
                    add_to(seg, piano(mtof(m + 12), beat * 0.8, 0.55), tb + i * beat / 2, pan=0.15 * (-1) ** i)
                add_to(seg, pad([mtof(m) for m in notes] + [mtof(notes[2] + 12)], bar, 0.8, 0.8, 2600), tb)
                add_to(seg, bass(mtof(r), beat * 1.8, 0.85), tb)
                add_to(seg, bass(mtof(r + 12), beat * 0.9, 0.6), tb + 2 * beat)
                add_to(seg, bass(mtof(r), beat * 0.9, 0.7), tb + 3 * beat)
                for i in range(4):
                    add_to(seg, k_hi, tb + i * beat)
                    add_to(seg, ht_lo, tb + i * beat + beat / 2)
                add_to(seg, cl_hi, tb + beat)
                add_to(seg, cl_hi, tb + 3 * beat)
                if b % 4 == 0:
                    for m, st, _ in melody:
                        add_to(seg, glock(mtof(m + 12), 0.5), tb + st * beat, pan=-0.2)

        L = int((t1 - t0) * SR)
        sseg = seg[: L + int(fade_out * SR)]
        e = np.ones(len(sseg), dtype=np.float32)
        fi = min(len(e), int(fade_in * SR))
        e[:fi] = np.linspace(0, 1, fi, dtype=np.float32)
        if len(sseg) > L:
            e[L:] = np.linspace(1, 0, len(sseg) - L, dtype=np.float32)
        i0 = int(t0 * SR)
        n = min(len(sseg), N - i0)
        MUS[i0 : i0 + n] += sseg[:n] * e[:n, None] * gain

    # Sectioned musical score timed to the full 10:47 emotional arc (or scales cleanly for short tests!)
    if duration_s <= 40.0:
        section(0.0, duration_s, 112, ["Am", "F", "C", "G"], "mystery", fade_in=0.2, fade_out=0.7, gain=1.0)
    else:
        section(0.0,   23.5,  112, ["Am", "F", "C", "G"],  "mystery", fade_in=0.2, fade_out=0.7, gain=1.0)
        section(23.5,  100.8, 116, ["C", "G", "Am", "F"],  "bouncy",  fade_in=0.5, fade_out=0.8, gain=0.95)
        section(100.8, 133.8, 108, ["Am", "Dm", "F", "Em"], "mystery", fade_in=0.5, fade_out=0.8, gain=0.95)
        section(133.8, 171.8, 104, ["C", "G", "Am", "F"],  "hope",    fade_in=0.5, fade_out=0.7, gain=0.95)
        section(171.8, 256.0, 106, ["Am", "F", "Dm", "Em"], "dark",    fade_in=0.4, fade_out=0.8, gain=1.0)
        section(256.0, 314.8, 110, ["Am", "F", "C", "G"],  "mystery", fade_in=0.5, fade_out=0.8, gain=1.0)
        section(314.8, 406.0, 88,  ["Am", "F", "C", "G"],  "piano",   fade_in=0.6, fade_out=0.9, gain=1.0)
        section(406.0, 477.0, 114, ["Dm", "Am", "F", "Em"], "dark",    fade_in=0.4, fade_out=0.7, gain=1.05)
        section(477.0, 552.0, 116, ["Am", "F", "C", "G"],  "swell",   fade_in=0.4, fade_out=0.8, gain=1.10)
        section(552.0, 578.0, 86,  ["C", "G", "Am", "F"],  "piano",   fade_in=0.6, fade_out=0.8, gain=1.0)
        section(578.0, duration_s, 114, ["C", "G", "Am", "F"], "finale", fade_in=0.5, fade_out=1.4, gain=1.05)

    # Story-synced SFX cues (whooshes, splashes, pops, dings, subscribe clicks, dramatic booms!)
    sfx_cues = [
        (0.05, boom(), 0.75), (5.55, splash(0.9), 0.9), (13.45, whoosh(0.45, True), 0.8),
        (18.10, thud(60, 0.35), 0.85), (23.5, whoosh(0.4, True), 0.7), (43.2, pop(950), 0.75),
        (51.5, splash(0.7), 0.75), (82.0, pop(880), 0.7), (100.8, thud(65, 0.35), 0.8),
        (137.8, splash(0.75), 0.85), (144.0, shimmer(1.0), 0.7), (176.2, whoosh(0.5, False), 0.85),
        (178.6, splash(0.85), 0.9), (182.15, notif(), 0.65), (206.5, thud(65, 0.35), 0.85),
        (256.0, whoosh(0.5, True), 0.8), (263.0, shimmer(1.2), 0.8), (284.5, thud(58, 0.4), 0.8),
        (344.5, splash(0.7), 0.8), (362.15, notif(), 0.65), (410.0, boom(), 0.85),
        (464.5, splash(0.65), 0.75), (472.0, pop(1100), 0.9), (475.5, shimmer(1.1), 0.85),
        (508.0, boom(), 0.95), (524.0, splash(0.95), 0.95), (542.15, notif(), 0.65),
        (545.2, shimmer(1.2), 0.85), (578.0, ding(1318.5, 0.9), 0.75), (622.8, notif(), 0.85),
    ]
    for st, wav_data, g in sfx_cues:
        if st < duration_s:
            add_to(SFX, wav_data, st, 0.0, g)

    # Read VO as float32 stereo & compute smooth auto-ducking envelope (exact Claude audio_k1.py mix!)
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(vo_path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
        capture_output=True,
        check=True,
    ).stdout
    vo = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)
    mono = np.zeros(N, dtype=np.float32)
    m = min(N, len(vo))
    mono[:m] = np.abs(vo[:m].mean(1))
    win = int(0.05 * SR)
    cs = np.concatenate([[0.0], np.cumsum(mono, dtype=np.float64)])
    envv = ((cs[win:] - cs[:-win]) / win).astype(np.float32)
    envv = np.pad(envv, (win // 2, N - len(envv) - win // 2), mode="edge")
    pos = envv[envv > 1e-4]
    thr = np.percentile(pos, 40) if len(pos) else 0.01
    act = (envv > thr * 0.6).astype(np.float32)
    hold = int(0.25 * SR)
    cs = np.concatenate([[0.0], np.cumsum(act, dtype=np.float64)])
    a2 = cs[hold:] - cs[:-hold]
    act = np.pad(a2, (hold // 2, N - len(a2) - hold // 2), mode="edge") > 0
    duck = np.where(act, 0.44, 1.0).astype(np.float32)
    k = int(0.12 * SR)
    cs = np.concatenate([[0.0], np.cumsum(duck, dtype=np.float64)])
    d2 = ((cs[k:] - cs[:-k]) / k).astype(np.float32)
    duck = np.pad(d2, (k // 2, N - len(d2) - k // 2), mode="edge")
    del cs, envv, act, a2, d2, mono
    gc.collect()

    mm = float(np.max(np.abs(MUS))) or 1.0
    sm = float(np.max(np.abs(SFX))) or 1.0
    fade_s = min(3.5, duration_s * 0.15)
    f0 = int((duration_s - fade_s) * SR)

    raw_mix = out_mix_wav.with_suffix(".raw.wav")
    with wave.open(str(raw_mix), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        CH_ = SR * 20
        for a in range(0, N, CH_):
            b = min(N, a + CH_)
            fade = np.ones(b - a, dtype=np.float32)
            idx = np.arange(a, b)
            fm = idx >= f0
            fade[fm] = (1.0 - (idx[fm] - f0) / max(1, N - f0)) ** 1.6
            v = np.zeros((b - a, 2), dtype=np.float32)
            vv = vo[a : min(b, len(vo))]
            v[: len(vv)] = vv
            # Exact Claude audio_k1 levels: vivid music (0.46 ducked under VO) + punchy SFX (0.50)
            x = v + (MUS[a:b] / mm) * 0.46 * (duck[a:b] * fade)[:, None] + (SFX[a:b] / sm) * 0.50 * fade[:, None]
            x = np.clip(x / 1.05, -1.0, 1.0)
            wf.writeframes((x * 32767.0).astype(np.int16).tobytes())

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(raw_mix),
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
            "-ar", str(SR), "-ac", "2", str(out_mix_wav),
        ],
        check=True,
    )
    raw_mix.unlink(missing_ok=True)


if __name__ == "__main__":
    if sys.argv[1] == "--remux":
        in_mp4 = Path(sys.argv[2])
        vo_path = Path(sys.argv[3])
        duration_s = float(sys.argv[4])
        out_mp4 = Path(sys.argv[5])
        mix_wav = out_mp4.with_suffix(".mix.wav")
        print(f"Synthesizing Claude-style sectioned score + SFX ({duration_s:.1f}s)...")
        build_score_and_mix(vo_path, duration_s, mix_wav)
        print(f"Remuxing audio onto {in_mp4.name} (zero video re-render)...")
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(in_mp4), "-i", str(mix_wav),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-shortest", str(out_mp4),
            ],
            check=True,
        )
        mix_wav.unlink(missing_ok=True)
        print(f"Remuxed {out_mp4} ({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)")
    else:
        frames_dir = Path(sys.argv[1])
        vo_path = Path(sys.argv[2])
        duration_s = float(sys.argv[3])
        out_mp4 = Path(sys.argv[4])
        work = Path("/tmp/gh_enc")
        work.mkdir(parents=True, exist_ok=True)
        mix_wav = work / "mix.wav"
        build_score_and_mix(vo_path, duration_s, mix_wav)
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-framerate", "24",
                "-i", str(frames_dir / "f%05d.jpg"),
                "-i", str(mix_wav),
                "-vf", "scale=1920:1080:flags=lanczos",
                "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                "-shortest", str(out_mp4),
            ],
            check=True,
        )
        print(f"Encoded {out_mp4} ({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)")
