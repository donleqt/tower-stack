"""Reads the whole script several times, cuts each read into its lines and measures it.

Run by launch.mjs: voice.py read <first> <count>, then voice.py cut.
"""

import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

AD = json.loads(Path("ad.json").read_text())
SAYS = [line["say"] for line in AD["lines"]]
# The room of a line ends where the next one starts.
STARTS = [line["at"] for line in AD["lines"]] + [AD["seconds"]]
ROOM = [end - start - 0.03 for start, end in zip(STARTS, STARTS[1:])]


# The regular man, a made-up voice, and what he says in voice.wav.
MAN = {
    "ref_audio": str(Path(__file__).with_name("voice.wav")),
    "ref_text": "Just tap! Back to lunch! The trail! The kids! Nothing needs you! Blip! Walk away. Know when you're needed!",
}


def read(first, count):
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    # "voice" in ad.json describes another man. He differs in each read.
    model = load_model(Path.home() / ".film/qwen" / ("VoiceDesign" if "voice" in AD else "Base"))
    man = {"instruct": AD["voice"]} if "voice" in AD else MAN
    for seed in range(first, first + count):
        mx.random.seed(seed)
        parts = model.generate(text=" ".join(SAYS), **man, lang_code="English", max_tokens=int(AD["seconds"] * 40))
        audio = np.concatenate([np.array(part.audio).reshape(-1) for part in parts])
        Path(f"reads/{seed}.txt").write_text(" ".join(SAYS))
        with wave.open(f"reads/{seed}.wav", "wb") as file:
            file.setnchannels(1)
            file.setsampwidth(2)
            file.setframerate(model.sample_rate)
            file.writeframes((np.clip(audio, -1, 1) * 32000).astype("<i2").tobytes())


def syllables(text):
    return max(1, sum(max(1, len(re.findall(r"[aeiouy]+", re.sub(r"e\b", "", word)))) for word in re.findall(r"[a-z']+", text.lower())))


def pitch(x, rate):
    """Semitones above 100 Hz every 10 ms, NaN where nobody speaks."""
    out, size, low, high = [], int(0.04 * rate), int(rate / 420), int(rate / 75)
    for start in range(0, len(x) - size - high, int(0.01 * rate)):
        a, b = x[start : start + size], x[start : start + size + high]
        if np.sqrt((a**2).mean()) < 0.02:
            out.append(np.nan)
            continue
        match = np.correlate(b, a, "valid") / np.sqrt(np.convolve(b**2, np.ones(size), "valid") * (a**2).sum() + 1e-9)
        match = match[low:high]
        peak = int(np.argmax(match >= match.max() * 0.93))
        while peak + 1 < len(match) and match[peak + 1] > match[peak]:
            peak += 1
        out.append(12 * np.log2(rate / (peak + low) / 100) if match[peak] > 0.7 else np.nan)
    return np.array(out)


def split(x, rate):
    """The start and end of each line in 1/100 s, at the pauses that fit the lines best."""
    step = int(0.01 * rate)
    level = np.array([np.sqrt((x[i : i + 2 * step] ** 2).mean()) for i in range(0, len(x) - 2 * step, step)])
    loud = np.flatnonzero(level > max(0.012, level.max() * 0.03))
    first, last = int(loud[0]), int(loud[-1]) + 1
    gaps = [(int(a) + 1, int(b)) for a, b in zip(loud, loud[1:]) if b - a > 4]
    marks = [(first, first), *sorted(gaps), (last, last)]
    sizes = [syllables(say) for say in SAYS]
    each = len(loud) / sum(sizes)
    best = {(0, 0): (0, [])}
    for n, size in enumerate(sizes):
        for (line, at), (cost, done) in list(best.items()):
            if line != n:
                continue
            for to in range(at + 1, len(marks)):
                if (n == len(sizes) - 1) != (to == len(marks) - 1):
                    continue
                long = (marks[to][0] - marks[at][1]) / (size * each + 8)
                total = cost + np.log(max(long, 0.05)) ** 2 * 4 - min(marks[to][1] - marks[to][0], 50) * 0.06
                if (n + 1, to) not in best or total < best[n + 1, to][0]:
                    best[n + 1, to] = (total, [*done, (marks[at][1], marks[to][0])])
    return best.get((len(sizes), len(marks) - 1), (0, None))[1]


def cut():
    found = {}
    for path in sorted(Path("reads").glob("*.wav"), key=lambda p: int(p.stem)):
        # A read of older lines would be cut in the wrong places.
        if path.with_suffix(".txt").read_text() != " ".join(SAYS):
            continue
        with wave.open(str(path)) as file:
            rate = file.getframerate()
            x = np.frombuffer(file.readframes(file.getnframes()), "<i2") / 32768
        lines = split(x, rate)
        if not lines:
            print(f"read {path.stem}: too few pauses to find the lines, skipped")
            continue
        tone = pitch(x, rate)
        said = tone[~np.isnan(tone)]
        ends = 0
        for a, b in lines:
            line = tone[a:b][~np.isnan(tone[a:b])]
            ends += len(line) > 24 and np.median(line[-6:]) >= np.median(line[-22:-8]) - 1
        speed = [(b - a) / 100 / room for (a, b), room in zip(lines, ROOM)]
        found[path.stem] = lines
        tight = [f'"{say}" {pace:.2f}x' for say, pace in zip(SAYS, speed) if pace > 1.1]
        print(
            f"read {path.stem}: pitch {100 * 2 ** (np.median(said) / 12):.0f} Hz, moves {np.percentile(said, 90) - np.percentile(said, 10):.0f} semitones,"
            f" {ends} lines hold or lift at the end, " + (f"too long for its room: {', '.join(tight)}" if tight else "every line fits, at most 1.1x faster")
        )
    Path("lines.json").write_text(json.dumps(found))


if sys.argv[1] == "read":
    read(int(sys.argv[2]), int(sys.argv[3]))
else:
    cut()
