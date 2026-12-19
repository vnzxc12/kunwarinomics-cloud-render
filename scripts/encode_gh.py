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

# Dark thriller ambient pad + phone chimes + sub-drops
SR = 48000
N = int(duration_s * SR)
t = np.arange(N) / SR
bed = np.zeros(N, dtype=np.float64)
chords = [
    (0.0, 5.5, [293.66, 349.23, 440.0]),
    (5.5, 13.7, [146.83, 220.0, 261.63, 329.63]),
    (13.7, 20.9, [116.54, 174.61, 220.0, 293.66]),
    (20.9, duration_s + 1.0, [130.81, 196.0, 246.94, 293.66]),
]
for s0, s1, freqs in chords:
    i0, i1 = int(s0 * SR), min(N, int(s1 * SR))
    if i1 <= i0:
        continue
    tt = np.arange(i1 - i0) / SR
    env = np.minimum(1.0, tt / 0.5) * np.minimum(1.0, np.maximum(0.0, (s1 - s0 - tt) / 0.6))
    sig = sum(np.sin(2 * np.pi * f * tt) + 0.15 * np.sin(4 * np.pi * f * tt) for f in freqs) / len(freqs)
    bed[i0:i1] += sig * env * 0.085

for hit_t, f_start, f_end, dur_h, amp in [(0.05, 95.0, 40.0, 1.4, 0.22), (21.1, 115.0, 36.0, 1.8, 0.26)]:
    i0 = int(hit_t * SR)
    ln = min(int(dur_h * SR), N - i0)
    if ln > 0:
        tt = np.arange(ln) / SR
        f_inst = f_start + (f_end - f_start) * (tt / dur_h)
        bed[i0:i0 + ln] += np.sin(2 * np.pi * np.cumsum(f_inst) / SR) * np.exp(-tt * 2.4) * amp

for ping_t in [9.8, 18.0, 21.1]:
    i0 = int(ping_t * SR)
    ln = min(int(0.45 * SR), N - i0)
    if ln > 0:
        tt = np.arange(ln) / SR
        bed[i0:i0 + ln] += (np.sin(2 * np.pi * 1174.66 * tt) + 0.4 * np.sin(2 * np.pi * 1760.0 * tt)) * np.exp(-tt * 9.0) * 0.14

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
