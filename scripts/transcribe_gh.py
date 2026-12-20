import json
import subprocess
import sys
import numpy as np
from faster_whisper import WhisperModel

vo_path = sys.argv[1]
out_js = sys.argv[2]
duration_s = float(sys.argv[3])
FPS = 30

print(f"Decoding {vo_path} to 16kHz mono float32 via ffmpeg...")
raw = subprocess.run(
    [
        "ffmpeg", "-v", "error", "-i", vo_path,
        "-ar", "16000", "-ac", "1", "-f", "f32le", "pipe:1",
    ],
    stdout=subprocess.PIPE,
    check=True,
).stdout
audio = np.frombuffer(raw, dtype=np.float32)

print(f"Transcribing {len(audio)/16000:.1f}s audio with faster-whisper (small, int8, tl)...")
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(
    audio,
    language="tl",
    word_timestamps=True,
    vad_filter=True,
    initial_prompt=(
        "Kaya kong huminga sa ilalim ng tubig. Pero ang mas nakakagulat, ngayon mismo, "
        "tumatalon ang crush ko sa lawa para iligtas ako. Lolo Arturo, Maya, Nanay, Tatay, "
        "Toto, Jun-Jun, Mang Kanor, Inday, sinigang, champorado, batya, lawa, allergic sa tubig, "
        "wedding ring, dilaw na payong, bota, Water District, drain valve."
    ),
)

W = []
PH = []
for seg in segments:
    if not seg.words:
        continue
    buf = []
    for wd in seg.words:
        txt = wd.word.strip()
        if not txt:
            continue
        buf.append((txt, max(0.0, wd.start), max(wd.start + 0.05, wd.end)))
        if len(buf) >= 7 or txt.endswith((".", "!", "?", ",")):
            a_idx = len(W)
            for t, s0, s1 in buf:
                W.append({"w": t, "a": round(s0 * FPS), "b": round(s1 * FPS)})
            b_idx = len(W) - 1
            PH.append([W[a_idx]["a"], W[b_idx]["b"], a_idx, b_idx])
            buf = []
    if buf:
        a_idx = len(W)
        for t, s0, s1 in buf:
            W.append({"w": t, "a": round(s0 * FPS), "b": round(s1 * FPS)})
        b_idx = len(W) - 1
        PH.append([W[a_idx]["a"], W[b_idx]["b"], a_idx, b_idx])

with open(out_js, "w", encoding="utf-8") as f:
    f.write(
        f"export const TOTAL = {round((duration_s + 2.0) * FPS)};\n"
        f"export const PH = {json.dumps(PH, ensure_ascii=False)};\n"
        f"export const WORDS = {json.dumps(W, ensure_ascii=False)};\n"
    )
print(f"Wrote {out_js}: {len(W)} exact words across {len(PH)} phrases (detected lang={info.language})")
