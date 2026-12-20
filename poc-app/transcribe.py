import json
import os
import subprocess
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

media = Path(os.environ.get("POC_MEDIA_DIR", "artifacts/media"))
model = WhisperModel(
    os.environ.get("POC_WHISPER_MODEL", "tiny"), device="cpu", compute_type="int8", cpu_threads=2,
    download_root=os.environ.get("POC_WHISPER_CACHE", "artifacts/runtime/whisper"),
)
results = []
for audio in sorted(media.glob("voice-[12].wav")):
    pcm = subprocess.run(
        [os.environ.get("POC_FFMPEG", "ffmpeg"), "-v", "error", "-i", str(audio),
         "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
        capture_output=True, check=True, timeout=30,
    ).stdout
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    segments, info = model.transcribe(samples, language="vi", beam_size=3)
    results.append({
        "source": audio.name,
        "language": info.language,
        "segments": [{"start": item.start, "end": item.end, "text": item.text} for item in segments],
    })
if len(results) != 2 or any(not item["segments"] for item in results):
    raise SystemExit("Transcription did not return segments for both scenes")
(media / "subtitle-asr-evidence.json").write_text(
    json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
print(f"Transcribed {len(results)} audio tracks")
