import argparse
import json
import os
import re
import subprocess
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel


def seconds(timestamp):
    hours, minutes, rest = timestamp.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + float(rest.replace(",", "."))


def read_cues(path):
    for cue in path.read_text(encoding="utf-8").strip().split("\n\n"):
        _, timing, *text = cue.splitlines()
        start, end = map(seconds, timing.split(" --> "))
        yield start, end, " ".join(text)


def normalize(text):
    return re.sub(r"[^\w]+", "", text.casefold())


def inspect(directory, model, ffmpeg, ffprobe, required):
    primary = directory / "product-9x16.mp4"
    audio_hashes = [subprocess.check_output([
        ffmpeg, "-v", "error", "-i", str(directory / f"product-{ratio}.mp4"),
        "-map", "0:a:0", "-c", "copy", "-f", "hash", "-",
    ], timeout=30).decode().strip() for ratio in ("9x16", "16x9", "1x1")]
    if len(set(audio_hashes)) != 1:
        raise ValueError(f"{directory} exports do not share the same audio track")
    duration = float(subprocess.check_output([
        ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(primary),
    ], timeout=30))
    cues = list(read_cues(directory / "subtitles.srt"))
    script = json.loads((directory / "storyboard-agent.json").read_text(encoding="utf-8"))
    expected_subtitles = [" ".join(scene.get("subtitle", scene["voice"]).split()) for scene in script["scenes"]]
    if [text for _, _, text in cues] != expected_subtitles:
        raise ValueError(f"{directory} subtitles differ from the verified script")
    pcm = subprocess.check_output([
        ffmpeg, "-v", "error", "-i", str(primary), "-map", "0:a:0",
        "-af", "aresample=16000:async=1", "-ac", "1", "-f", "s16le", "-",
    ], timeout=30)
    audio = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    results = []
    for index, (start, end, text) in enumerate(cues):
        window_start = 0 if index == 0 else (cues[index - 1][1] + start) / 2
        window_end = duration if index + 1 == len(cues) else (end + cues[index + 1][0]) / 2
        segments, info = model.transcribe(audio[round(window_start * 16000):round(window_end * 16000)],
                                          language="vi", beam_size=5, word_timestamps=True)
        segments = list(segments)
        words = [word for segment in segments for word in segment.words]
        observed = "".join(segment.text for segment in segments).strip()
        if not words or not 0 <= start < end <= duration:
            raise ValueError(f"{directory} cue {index + 1} has invalid media timing")
        onset = float(words[0].start + window_start)
        offset = float(words[-1].end + window_start)
        timing_ok = abs(onset - start) <= 0.45 and abs(offset - end) <= 0.45
        results.append({"script": text, "transcript": observed, "language": info.language,
                        "subtitle": [start, end], "speech": [round(onset, 3), round(offset, 3)],
                        "timingWithin450ms": timing_ok})
    transcript = normalize(" ".join(result["transcript"] for result in results))
    terms = {term: normalize(term) in transcript for term in required}
    evidence = {"file": str(primary), "audioHash": audio_hashes[0], "cues": results,
                "requiredTerms": terms, "passed": all(terms.values()) and
                all(result["timingWithin450ms"] for result in results)}
    return evidence


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--require", action="append", required=True)
    args = parser.parse_args()
    model_name = os.environ.get("POC_VOICE_AUDIT_MODEL", "large-v3-turbo")
    model = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=4,
                         download_root=os.environ.get("POC_WHISPER_CACHE", "artifacts/runtime/whisper"))
    evidence = inspect(args.directory, model, os.environ.get("POC_FFMPEG", "ffmpeg"),
                       os.environ.get("POC_FFPROBE", "ffprobe"), args.require)
    evidence["model"] = model_name
    serialized = json.dumps(evidence, ensure_ascii=False, indent=2) + "\n"
    (args.directory / "voice-acceptance.json").write_text(serialized, encoding="utf-8")
    print(serialized, end="")
    if not evidence["passed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
