"""Analysis of a student's practice recording against the reference score.

Pipeline:
1. Load the recording and trim the silence at the start and end.
2. Build chroma features (energy per pitch class) for the recording, and an
   equivalent chroma "template" from the MIDI score.
3. Align the two with dynamic time warping (DTW), which gives the moment in
   the recording that matches every moment in the score.
4. Using that alignment:
   - per note: check the recording's CQT spectrum for the expected pitch at
     the aligned time, which catches missed or wrong notes;
   - per bar: compare how long the student took with the score, which
     catches hesitations, stops and rushing;
   - per bar: measure how badly the harmony matches, which catches bars that
     went wrong in general.

Limits: this is signal processing, not full transcription. It reports which
expected notes were *not heard clearly*, but cannot always tell a wrong note
from a missed one, and it can miss extra notes the student added. The teacher
should treat the result as guidance.
"""

from dataclasses import asdict, dataclass, field
from pathlib import Path

import librosa
import numpy as np

from .audio import SAMPLE_RATE, load_audio
from .score import Score, load_score, note_name

HOP = 512
FRAME_SEC = HOP / SAMPLE_RATE
LOWEST_PIANO_NOTE = 21  # A0

# Thresholds, tuned on synthesized recordings (see tests/test_analyzer.py).
NOTE_PRESENT_DB = 10.0  # an expected note must be within this many dB of the loudest pitch (correct notes: ~0-6 dB, a neighbour note leaking in: ~15+ dB)
HESITATION_RATIO = 1.4  # a bar taking 40% longer than the student's usual pace
HESITATION_MIN_SEC = 0.3
RUSH_RATIO = 0.7
BAR_MISMATCH_COST = 0.3


@dataclass
class Mistake:
    kind: str  # missed_or_wrong_note | hesitation | rushing | bar_mismatch
    bar: int | None
    detail: str


@dataclass
class AnalysisResult:
    summary: str
    duration_seconds: float = 0.0
    bar_count: int | None = None  # number of bars in the score (for drawing the bar map)
    accuracy_percent: float | None = None  # share of the score's notes that were heard
    tempo_percent: float | None = None  # student's average tempo relative to the score
    problem_bars: list[int] = field(default_factory=list)
    mistakes: list[Mistake] = field(default_factory=list)
    practice_suggestions: list[str] = field(default_factory=list)
    partial: bool = False  # the take stopped well before the end of the piece
    score_bpm: float | None = None  # the tempo written in the score
    avg_bpm: float | None = None  # the student's average tempo (estimated from the audio when there's no score)
    bar_bpm: list[float] = field(default_factory=list)  # the student's tempo in each bar, in bar order

    def to_dict(self) -> dict:
        return asdict(self)


def analyze_recording(audio_path: Path, reference_score: Path | None = None) -> AnalysisResult:
    y = load_audio(audio_path)
    if y.size == 0 or np.max(np.abs(y)) < 1e-3:
        return AnalysisResult(summary="ההקלטה שקטה. בדקו את המיקרופון והקליטו שוב.")

    y, _ = librosa.effects.trim(y, top_db=35)
    duration = len(y) / SAMPLE_RATE
    if duration < 0.5:
        return AnalysisResult(summary="ההקלטה קצרה מדי לניתוח. הקליטו לפחות כמה תיבות.", duration_seconds=duration)

    if reference_score is None:
        return _analyze_without_score(y, duration)
    return _analyze_against_score(y, duration, load_score(reference_score))


def _analyze_without_score(y: np.ndarray, duration: float) -> AnalysisResult:
    tempo, _ = librosa.beat.beat_track(y=y, sr=SAMPLE_RATE, hop_length=HOP)
    bpm = float(np.atleast_1d(tempo)[0])
    return AnalysisResult(
        summary=(
            f"הוקלטו {duration:.0f} שניות של נגינה (בערך {bpm:.0f} פעימות לדקה). "
            "לא צורף תו לתרגיל, ולכן אי אפשר לזהות טעויות."
        ),
        duration_seconds=round(duration, 1),
        practice_suggestions=["בקשו מהמורה לצרף את התווים (קובץ MIDI) לתרגיל."],
        avg_bpm=float(round(bpm)) if bpm > 0 else None,
    )


def _score_chroma(score: Score, n_frames: int) -> np.ndarray:
    chroma = np.full((12, n_frames), 1e-3)
    for note in score.notes:
        start = int(note.start / FRAME_SEC)
        end = max(start + 1, int(note.end / FRAME_SEC))
        decay = np.exp(-np.arange(end - start) * FRAME_SEC / 0.8)  # piano notes fade out
        chroma[note.pitch % 12, start:end] += np.maximum(decay, 0.3)[: max(0, min(end, n_frames) - start)]
    return librosa.util.normalize(chroma, axis=0)


PARTIAL_TAKE_RATIO = 0.5  # a take shorter than half the score's length is treated as partial


def _analyze_against_score(y: np.ndarray, duration: float, score: Score) -> AnalysisResult:
    # A take much shorter than the piece can't be aligned meaningfully: the alignment would
    # squeeze the whole score into it and report a wild tempo and mistakes everywhere.
    if duration < score.duration * PARTIAL_TAKE_RATIO:
        return AnalysisResult(
            summary=(
                f"ההקלטה ({duration:.0f} שניות) קצרה בהרבה מהיצירה (כ-{score.duration:.0f} שניות בקצב הכתוב), "
                "כנראה הוקלט רק חלק ממנה. נגנו את כל היצירה מההתחלה ועד הסוף כדי לקבל ניתוח."
            ),
            duration_seconds=round(duration, 1),
            practice_suggestions=["הקליטו את היצירה כולה, מההתחלה ועד הסוף."],
            partial=True,
            score_bpm=round(float(score.tempo_bpm), 1),
        )
    n_ref = int(np.ceil(score.duration / FRAME_SEC)) + 1
    ref = _score_chroma(score, n_ref)
    played = librosa.util.normalize(
        librosa.feature.chroma_cqt(y=y, sr=SAMPLE_RATE, hop_length=HOP) + 1e-3, axis=0
    )

    _, wp = librosa.sequence.dtw(X=ref, Y=played, metric="cosine")
    wp = wp[::-1]

    # For every score frame, the first matching recording frame.
    ref_to_played = np.zeros(n_ref, dtype=int)
    seen = np.zeros(n_ref, dtype=bool)
    for i, j in wp:
        if not seen[i]:
            ref_to_played[i], seen[i] = j, True
    step_cost = 1 - np.sum(ref[:, wp[:, 0]] * played[:, wp[:, 1]], axis=0)

    def to_played_sec(score_sec: float) -> float:
        return ref_to_played[min(int(score_sec / FRAME_SEC), n_ref - 1)] * FRAME_SEC

    mistakes: list[Mistake] = []
    bar_problems: dict[int, int] = {}

    # 1. Notes: is each expected pitch audible where the alignment says it should be?
    cqt_db = librosa.amplitude_to_db(
        np.abs(librosa.cqt(y, sr=SAMPLE_RATE, hop_length=HOP,
                           fmin=librosa.midi_to_hz(LOWEST_PIANO_NOTE), n_bins=88)),
        ref=np.max,
    )
    missed_by_bar: dict[int, list[str]] = {}
    for note in score.notes:
        j = ref_to_played[min(int(note.start / FRAME_SEC), n_ref - 1)]
        window = cqt_db[:, max(0, j - 2): j + 6]
        if window.size == 0:
            missed_by_bar.setdefault(note.bar, []).append(note_name(note.pitch))
            continue
        loudest = window.max(axis=1)
        if loudest[note.pitch - LOWEST_PIANO_NOTE] < loudest.max() - NOTE_PRESENT_DB:
            missed_by_bar.setdefault(note.bar, []).append(note_name(note.pitch))
    for bar, names in sorted(missed_by_bar.items()):
        mistakes.append(Mistake("missed_or_wrong_note", bar, f"לא נשמעו בבירור: {', '.join(names)}"))
        bar_problems[bar] = bar_problems.get(bar, 0) + len(names)
    missed_total = sum(len(v) for v in missed_by_bar.values())
    accuracy = 100 * (1 - missed_total / len(score.notes))

    # 2. Timing: how long did the student take for each bar?
    played_starts = [to_played_sec(t) for t in score.bar_starts[:-1]] + [ref_to_played[-1] * FRAME_SEC]
    ratios = []
    for b in range(score.bar_count):
        ref_len = score.bar_starts[b + 1] - score.bar_starts[b]
        ratios.append((played_starts[b + 1] - played_starts[b]) / ref_len if ref_len > 0 else 1.0)
    typical = float(np.median(ratios))
    for b, ratio in enumerate(ratios, start=1):
        ref_len = score.bar_starts[b] - score.bar_starts[b - 1]
        extra = (ratio - typical) * ref_len
        if ratio > typical * HESITATION_RATIO and extra > HESITATION_MIN_SEC:
            mistakes.append(Mistake("hesitation", b, f"האטה או עצירה (בערך {extra:.1f} שניות יותר)"))
            bar_problems[b] = bar_problems.get(b, 0) + 2
        elif ratio < typical * RUSH_RATIO:
            mistakes.append(Mistake("rushing", b, "נוגנה מהר יותר משאר היצירה"))
            bar_problems[b] = bar_problems.get(b, 0) + 1
    overall_ratio = (played_starts[-1] - played_starts[0]) / score.duration
    tempo_percent = 100 / overall_ratio if overall_ratio > 0 else None
    score_bpm = round(float(score.tempo_bpm), 1)
    # A bar that took twice as long as written was played at half the written tempo.
    bar_bpm = [float(round(score_bpm / r)) if r > 0 else 0.0 for r in ratios]
    avg_bpm = float(round(score_bpm * tempo_percent / 100)) if tempo_percent else None

    # 3. Bars whose harmony matched badly, not already explained by missed notes.
    for b in range(1, score.bar_count + 1):
        lo, hi = score.bar_starts[b - 1] / FRAME_SEC, score.bar_starts[b] / FRAME_SEC
        in_bar = (wp[:, 0] >= lo) & (wp[:, 0] < hi)
        if in_bar.any() and step_cost[in_bar].mean() > BAR_MISMATCH_COST and b not in missed_by_bar:
            mistakes.append(Mistake("bar_mismatch", b, "התווים בתיבה הזאת לא תואמים לתווים הכתובים"))
            bar_problems[b] = bar_problems.get(b, 0) + 1

    mistakes.sort(key=lambda m: (m.bar or 0, m.kind))
    problem_bars = sorted(bar_problems, key=lambda b: (-bar_problems[b], b))[:5]

    return AnalysisResult(
        summary=_summary(accuracy, tempo_percent, problem_bars),
        duration_seconds=round(duration, 1),
        bar_count=score.bar_count,
        accuracy_percent=round(accuracy, 1),
        tempo_percent=round(tempo_percent, 1) if tempo_percent else None,
        problem_bars=sorted(problem_bars),
        mistakes=mistakes,
        practice_suggestions=_suggestions(mistakes, problem_bars, tempo_percent, score.tempo_bpm),
        score_bpm=score_bpm,
        avg_bpm=avg_bpm,
        bar_bpm=bar_bpm,
    )


def _bar_ranges(bars: list[int]) -> str:
    """[3, 4, 5, 9] -> 'תיבות 3–5, 9'."""
    if not bars:
        return ""
    bars = sorted(bars)
    parts, start, prev = [], bars[0], bars[0]
    for b in bars[1:] + [None]:
        if b is not None and b == prev + 1:
            prev = b
            continue
        parts.append(f"{start}–{prev}" if start != prev else str(start))
        if b is not None:
            start = prev = b
    return ("תיבה " if len(bars) == 1 else "תיבות ") + ", ".join(parts)


def _summary(accuracy: float, tempo_percent: float | None, problem_bars: list[int]) -> str:
    text = f"כ-{accuracy:.0f}% מהתווים נשמעו נכון"
    if tempo_percent:
        text += f", בקצב של {tempo_percent:.0f}% מהקצב הכתוב"
    text += "."
    if problem_bars:
        text += f" רוב הקשיים ב{_bar_ranges(problem_bars)}."
    else:
        text += " לא נמצאו בעיות בולטות."
    return text


def _suggestions(mistakes: list[Mistake], problem_bars: list[int], tempo_percent: float | None,
                 score_bpm: float) -> list[str]:
    tips: list[str] = []
    note_bars = sorted({m.bar for m in mistakes if m.kind in ("missed_or_wrong_note", "bar_mismatch") and m.bar})
    if note_bars:
        tips.append(f"תרגלו את {_bar_ranges(note_bars)} לאט, כל יד בנפרד, ואחר כך בשתי ידיים.")
    hesitation_bars = sorted({m.bar for m in mistakes if m.kind == "hesitation" and m.bar})
    if hesitation_bars:
        slow = round(score_bpm * 0.7)
        tips.append(
            f"הנגינה נעצרה או האטה ב{_bar_ranges(hesitation_bars)}. נגנו את הקטע הזה שוב ושוב "
            f"עם מטרונום על {slow} בערך, עד שהוא זורם, ואז האיצו בהדרגה."
        )
    if any(m.kind == "rushing" for m in mistakes):
        tips.append("חלק מהתיבות נוגנו מהר מדי. שמרו על דופק יציב בעזרת מטרונום.")
    if tempo_percent and tempo_percent < 85:
        tips.append(
            f"הקצב הכללי היה {tempo_percent:.0f}% מהקצב הכתוב. זה בסדר בשלב הלמידה; "
            "העלו את המטרונום בהדרגה."
        )
    elif tempo_percent and tempo_percent > 115:
        tips.append(f"הקצב הכללי היה {tempo_percent:.0f}% מהקצב הכתוב. האטו ונגנו בצורה אחידה יותר.")
    if not tips:
        tips.append("ביצוע טוב! נסו לנגן עם יותר הבעה, או המשיכו לקטע הבא.")
    return tips
