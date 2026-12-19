import subprocess
import sys
import wave
from pathlib import Path
import numpy as np

frames_dir = Path(sys.argv[1])
vo_path = Path(sys.argv[2])
duration_s = float(sys.argv[3])
out_mp4 = Path(sys.argv[4])
fps = 24

work = Path("/tmp/gh_enc")
work.mkdir(parents=True, exist_ok=True)

vo_wav = work / "vo.wav"
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error", "-i", str(vo_path),
        "-t", f"{duration_s:.3f}",
        "-af", f"afade=t=out:st={max(0, duration_s - 0.55):.3f}:d=0.55",
        "-ar", "48000", "-ac", "2", str(vo_wav),
    ],
    check=True,
)

# Atmospheric underwater mystery + warm lakeside synth bed + splash & sub-drop SFX
SR = 48000
N = int(duration_s * SR)
t = np.arange(N) / SR
bed = np.zeros(N, dtype=np.float64)

# Dreamy aquatic chords shifting into deeper mystery for the underwater house reveal
chords = [
    (0.0, 2.6, [196.00, 246.94, 293.66, 392.00]),   # Gmaj7 airy underwater
    (2.6, 8.4, [164.81, 246.94, 293.66, 369.99]),   # Em9 lakeside tension
    (8.4, 13.5, [130.81, 196.00, 246.94, 329.63]),  # Cmaj7 poignant flashback
    (13.5, 18.1, [146.83, 220.00, 261.63, 329.63]), # Dm9 underwater house reveal
    (18.1, duration_s + 1.0, [110.00, 164.81, 196.00, 246.94]), # Am9 deep mystery
]
for s0, s1, freqs in chords:
    i0, i1 = int(s0 * SR), min(N, int(s1 * SR))
    if i1 <= i0:
        continue
    tt = np.arange(i1 - i0) / SR
    env = np.minimum(1.0, tt / 0.55) * np.minimum(1.0, np.maximum(0.0, (s1 - s0 - tt) / 0.65))
    shimmer = 1.0 + 0.08 * np.sin(2 * np.pi * 0.45 * tt)
    sig = sum(np.sin(2 * np.pi * f * tt) + 0.12 * np.sin(4 * np.pi * f * tt) for f in freqs) / len(freqs)
    bed[i0:i1] += sig * env * shimmer * 0.085

# Deep underwater sub-drops on big story reveals
for hit_t, f_start, f_end, dur_h, amp in [
    (0.05, 88.0, 42.0, 1.3, 0.18),
    (13.55, 96.0, 38.0, 1.5, 0.22),
    (18.20, 108.0, 34.0, 1.8, 0.25),
]:
    i0 = int(hit_t * SR)
    ln = min(int(dur_h * SR), N - i0)
    if ln > 0:
        tt = np.arange(ln) / SR
        f_inst = f_start + (f_end - f_start) * (tt / dur_h)
        bed[i0:i0 + ln] += np.sin(2 * np.pi * np.cumsum(f_inst) / SR) * np.exp(-tt * 2.2) * amp

# Soft water plunge splash burst at 5.65s (filtered noise + low bubble sweep)
rng = np.random.default_rng(42)
sp_i0 = int(5.60 * SR)
sp_ln = min(int(0.85 * SR), N - sp_i0)
if sp_ln > 0:
    tt = np.arange(sp_ln) / SR
    noise = rng.standard_normal(sp_ln)
    # Simple moving-average lowpass for underwater splash feel
    kernel = np.ones(24) / 24.0
    smooth = np.convolve(noise, kernel, mode="same")
    env = np.minimum(1.0, tt / 0.04) * np.exp(-tt * 3.8)
    bed[sp_i0:sp_i0 + sp_ln] += smooth * env * 0.24

# Gentle bubble plops in underwater shots
for bt, bf in [(0.8, 520.0), (1.7, 680.0), (6.3, 480.0), (7.1, 610.0), (14.4, 440.0), (19.6, 390.0)]:
    i0 = int(bt * SR)
    ln = min(int(0.14 * SR), N - i0)
    if ln > 0:
        tt = np.arange(ln) / SR
        f_inst = bf * (1.0 + 1.4 * tt / 0.14)
        bed[i0:i0 + ln] += np.sin(2 * np.pi * np.cumsum(f_inst) / SR) * np.exp(-tt * 22.0) * 0.07

bed *= np.minimum(1.0, t / 0.4) * np.minimum(1.0, np.maximum(0.0, (duration_s - t) / 0.7))
bed_i16 = np.clip(bed * 32767, -32767, 32767).astype(np.int16)
stereo = np.stack([bed_i16, bed_i16], axis=1).reshape(-1)
bed_wav = work / "bed.wav"
with wave.open(str(bed_wav), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(stereo.tobytes())

mix_wav = work / "mix.wav"
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(vo_wav), "-i", str(bed_wav),
        "-filter_complex", "[0:a]volume=1.0[v];[1:a]volume=0.55[m];[v][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", str(mix_wav),
    ],
    check=True,
)

subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error",
        "-framerate", str(fps),
        "-i", str(frames_dir / "f%04d.jpg"),
        "-i", str(mix_wav),
        "-vf", "scale=1920:1080:flags=lanczos",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
        "-shortest", str(out_mp4),
    ],
    check=True,
)
print(f"Encoded {out_mp4} ({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)")
