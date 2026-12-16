"""Reading a reference score from a MIDI file."""

from dataclasses import dataclass
from pathlib import Path

import mido


@dataclass(frozen=True)
class ScoreNote:
    pitch: int  # MIDI note number (60 = middle C)
    start: float  # seconds
    end: float  # seconds
    bar: int  # 1-based bar number


@dataclass
class Score:
    notes: list[ScoreNote]
    bar_starts: list[float]  # start time (s) of every bar, plus the end of the last bar
    tempo_bpm: float

    @property
    def duration(self) -> float:
        return self.bar_starts[-1]

    @property
    def bar_count(self) -> int:
        return len(self.bar_starts) - 1


NOTE_NAMES = ["דו", "דו#", "רה", "רה#", "מי", "פה", "פה#", "סול", "סול#", "לה", "לה#", "סי"]
LETTER_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def note_name(pitch: int) -> str:
    """60 -> 'דו (C4)': solfège as taught in Israel, plus the letter name with its octave."""
    return f"{NOTE_NAMES[pitch % 12]} ({LETTER_NAMES[pitch % 12]}{pitch // 12 - 1})"


def load_score(path: Path) -> Score:
    mid = mido.MidiFile(str(path))
    tpb = mid.ticks_per_beat

    # Merge all tracks into one stream of (absolute_tick, message).
    events: list[tuple[int, mido.Message]] = []
    for track in mid.tracks:
        tick = 0
        for msg in track:
            tick += msg.time
            events.append((tick, msg))
    events.sort(key=lambda e: e[0])

    tempo_changes: list[tuple[int, int]] = [(0, 500_000)]  # (tick, microseconds per beat)
    numerator, denominator = 4, 4
    time_sig_seen = False
    for tick, msg in events:
        if msg.type == "set_tempo":
            if tick == 0:
                tempo_changes[0] = (0, msg.tempo)
            else:
                tempo_changes.append((tick, msg.tempo))
        elif msg.type == "time_signature" and not time_sig_seen:
            numerator, denominator = msg.numerator, msg.denominator
            time_sig_seen = True

    def tick_to_sec(target: int) -> float:
        seconds, prev_tick, prev_tempo = 0.0, 0, tempo_changes[0][1]
        for change_tick, tempo in tempo_changes[1:]:
            if change_tick >= target:
                break
            seconds += mido.tick2second(change_tick - prev_tick, tpb, prev_tempo)
            prev_tick, prev_tempo = change_tick, tempo
        return seconds + mido.tick2second(target - prev_tick, tpb, prev_tempo)

    ticks_per_bar = int(tpb * numerator * 4 / denominator)

    open_notes: dict[tuple[int, int], int] = {}  # (channel, pitch) -> start tick
    raw: list[tuple[int, int, int]] = []  # (pitch, start_tick, end_tick)
    for tick, msg in events:
        if msg.type == "note_on" and msg.velocity > 0:
            open_notes[(msg.channel, msg.note)] = tick
        elif msg.type in ("note_off", "note_on"):
            start = open_notes.pop((msg.channel, msg.note), None)
            if start is not None and tick > start:
                raw.append((msg.note, start, tick))
    if not raw:
        raise ValueError("בקובץ ה-MIDI אין תווים")

    raw.sort(key=lambda n: (n[1], n[0]))
    last_tick = max(end for _, _, end in raw)
    bar_count = -(-last_tick // ticks_per_bar)  # ceil

    notes = [
        ScoreNote(pitch=p, start=tick_to_sec(s), end=tick_to_sec(e), bar=s // ticks_per_bar + 1)
        for p, s, e in raw
    ]
    bar_starts = [tick_to_sec(b * ticks_per_bar) for b in range(bar_count + 1)]
    return Score(notes=notes, bar_starts=bar_starts, tempo_bpm=60_000_000 / tempo_changes[0][1])
