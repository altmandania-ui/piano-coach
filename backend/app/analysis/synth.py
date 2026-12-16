"""Helpers that build small MIDI scores and synthesize piano-like recordings of them."""

from pathlib import Path

import mido
import numpy as np
import soundfile as sf

SR = 22050

# A 4-bar piece in 4/4 at 120 BPM: a melody in quarter notes with a left-hand bass note per bar.
# Each entry: (bar, beat, pitch, beats)
PIECE = [
    *[(1, i, p, 1) for i, p in enumerate([60, 62, 64, 65])],
    *[(2, i, p, 1) for i, p in enumerate([67, 65, 64, 62])],
    *[(3, i, p, 1) for i, p in enumerate([64, 65, 67, 69])],
    *[(4, i, p, 1) for i, p in enumerate([67, 64, 62, 60])],
    (1, 0, 48, 4), (2, 0, 43, 4), (3, 0, 48, 4), (4, 0, 43, 2), (4, 2, 48, 2),
]
BPM = 120


def write_midi(path: Path, notes=PIECE, bpm=BPM) -> Path:
    mid = mido.MidiFile(ticks_per_beat=480)
    track = mido.MidiTrack()
    mid.tracks.append(track)
    track.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm), time=0))
    track.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    events = []
    for bar, beat, pitch, beats in notes:
        start = ((bar - 1) * 4 + beat) * 480
        events.append((start, 1, pitch))
        events.append((start + int(beats * 480) - 10, 0, pitch))
    events.sort(key=lambda e: (e[0], e[1]))
    now = 0
    for tick, on, pitch in events:
        track.append(mido.Message("note_on" if on else "note_off", note=pitch, velocity=80 if on else 0,
                                  time=tick - now))
        now = tick
    mid.save(str(path))
    return path


def _tone(pitch: int, seconds: float) -> np.ndarray:
    t = np.arange(int(seconds * SR)) / SR
    f = 440 * 2 ** ((pitch - 69) / 12)
    wave = sum(np.sin(2 * np.pi * f * h * t) / h**1.5 for h in range(1, 6) if f * h < SR / 2)
    attack = np.minimum(1, t / 0.005)
    return wave * attack * np.exp(-t / 0.7)


def synthesize(path: Path, notes=PIECE, bpm=BPM, bar_stretch: dict[int, float] | None = None,
               lead_in: float = 0.5) -> Path:
    """Render notes to a WAV. bar_stretch={2: 2.0} plays bar 2 twice as slowly (a hesitation)."""
    bar_stretch = bar_stretch or {}
    beat = 60 / bpm
    bar_start = {1: lead_in}
    for b in range(1, 6):
        bar_start[b + 1] = bar_start[b] + 4 * beat * bar_stretch.get(b, 1.0)
    total = bar_start[5] + 1.5
    out = np.zeros(int(total * SR))
    for bar, b_beat, pitch, beats in notes:
        k = bar_stretch.get(bar, 1.0)
        start = bar_start[bar] + b_beat * beat * k
        tone = _tone(pitch, beats * beat * k + 0.3)
        i = int(start * SR)
        out[i: i + len(tone)] += tone[: len(out) - i]
    out = 0.3 * out / np.max(np.abs(out))
    out += np.random.default_rng(0).normal(0, 0.002, len(out))  # a little room noise
    sf.write(str(path), out, SR)
    return path
