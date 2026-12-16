"""Audio analysis of a student's practice recording.

This is the heart of the project and is still a stub. The planned pipeline:

1. Transcribe the audio to notes (e.g. Spotify's basic-pitch, or librosa pYIN
   for a simpler monophonic first version).
2. Align the played notes against the reference score (MusicXML/MIDI) with
   dynamic time warping.
3. Report wrong notes, missed notes, rhythm/tempo drift and the bars where
   they cluster, so the teacher knows what the student needs to practise.
"""

from dataclasses import asdict, dataclass, field
from pathlib import Path


@dataclass
class Mistake:
    kind: str  # wrong_note | missed_note | rhythm | tempo
    bar: int | None
    detail: str


@dataclass
class AnalysisResult:
    summary: str
    mistakes: list[Mistake] = field(default_factory=list)
    practice_suggestions: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


def analyze_recording(audio_path: Path, reference_score: Path | None = None) -> AnalysisResult:
    """Analyse a recording. TODO: replace this stub with the real pipeline."""
    size_kb = audio_path.stat().st_size / 1024 if audio_path.exists() else 0
    return AnalysisResult(
        summary=f"Recording received ({size_kb:.0f} KB). Automatic analysis is not implemented yet.",
        mistakes=[],
        practice_suggestions=[],
    )
