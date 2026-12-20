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
        "-af", f"afade=t=out:st={max(0, duration_s - 0.8):.3f}:d=0.8",
        "-ar", "48000", "-ac", "2", str(vo_wav),
    ],
    check=True,
)

# Full-episode atmospheric aquatic & mystery synth score (chunked low-RAM generation for 10+ min!)
SR = 48000
N = int(duration_s * SR)
bed = np.zeros(N, dtype=np.float32)

# Gentle 12-second looping cinematic chord progression across the full episode
prog = [
    [196.00, 246.94, 293.66, 392.00],  # Gmaj7 airy underwater
    [164.81, 246.94, 293.66, 369.99],  # Em9 nostalgic
    [130.81, 196.00, 246.94, 329.63],  # Cmaj7 heartfelt
    [146.83, 220.00, 261.63, 329.63],  # Dm9 mystery
]
seg_s = 12.0
cur = 0.0
idx = 0
while cur < duration_s:
    s0 = cur
    s1 = min(duration_s, cur + seg_s)
    i0, i1 = int(s0 * SR), min(N, int(s1 * SR))
    if i1 > i0:
        tt = np.arange(i1 - i0, dtype=np.float32) / SR
        env = np.minimum(1.0, tt / 1.2) * np.minimum(1.0, np.maximum(0.0, (s1 - s0 - tt) / 1.2))
        freqs = prog[idx % len(prog)]
        # Deeper tension during climax (470s - 544s)
        if 470.0 <= s0 <= 544.0:
            freqs = [110.00, 164.81, 196.00, 246.94]
        sig = np.zeros_like(tt)
        for f in freqs:
            sig += np.sin(2.0 * np.pi * f * tt) + 0.12 * np.sin(4.0 * np.pi * f * tt)
        sig /= len(freqs)
        bed[i0:i1] += sig * env * 0.075
    cur += seg_s
    idx += 1

# Key story sub-drops (hook, underwater house, vortex climax, Maya breathes)
for hit_t, f_start, f_end, dur_h, amp in [
    (0.05, 88.0, 42.0, 1.3, 0.18),
    (13.55, 96.0, 38.0, 1.5, 0.20),
    (266.0, 96.0, 38.0, 1.6, 0.20),
    (472.5, 112.0, 34.0, 2.0, 0.24),
    (526.5, 92.0, 44.0, 1.5, 0.18),
]:
    if hit_t < duration_s:
        i0 = int(hit_t * SR)
        ln = min(int(dur_h * SR), N - i0)
        if ln > 0:
            tt = np.arange(ln, dtype=np.float32) / SR
            f_inst = f_start + (f_end - f_start) * (tt / dur_h)
            bed[i0:i0 + ln] += np.sin(2.0 * np.pi * np.cumsum(f_inst) / SR) * np.exp(-tt * 2.2) * amp

# Master fade in/out
fi = min(N, int(0.5 * SR))
fo = min(N, int(1.2 * SR))
bed[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
bed[N - fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)

bed_wav = work / "bed.wav"
with wave.open(str(bed_wav), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    chunk_sz = SR * 10
    for pos in range(0, N, chunk_sz):
        sl = np.clip(bed[pos:pos + chunk_sz] * 32767.0, -32767, 32767).astype(np.int16)
        wf.writeframes(np.stack([sl, sl], axis=1).reshape(-1).tobytes())

mix_wav = work / "mix.wav"
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(vo_wav), "-i", str(bed_wav),
        "-filter_complex", "[0:a]volume=1.0[v];[1:a]volume=0.52[m];[v][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", str(mix_wav),
    ],
    check=True,
)

# Check frame filename pattern (f0000.jpg .. f15524.jpg; 4 digits up to 9999, 5 digits from 10000 -> use glob!)
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error",
        "-framerate", str(fps),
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
