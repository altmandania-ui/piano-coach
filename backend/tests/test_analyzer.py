from app.analysis import analyze_recording
from app.analysis.score import load_score

from app.analysis.synth import PIECE, synthesize, write_midi


def kinds_in_bar(result, bar):
    return {m.kind for m in result.mistakes if m.bar == bar}


def test_load_score_bars_and_tempo(tmp_path):
    score = load_score(write_midi(tmp_path / "piece.mid"))
    assert score.bar_count == 4
    assert round(score.tempo_bpm) == 120
    assert score.bar_starts[1] == 2.0  # 4 beats at 120 BPM
    assert {n.bar for n in score.notes if n.pitch == 69} == {3}


def test_correct_take_has_no_mistakes(tmp_path):
    midi = write_midi(tmp_path / "piece.mid")
    result = analyze_recording(synthesize(tmp_path / "take.wav"), midi)
    assert result.accuracy_percent >= 95, result
    assert 90 <= result.tempo_percent <= 110, result
    assert result.mistakes == [], result.mistakes
    assert result.bar_count == 4


def test_wrong_notes_are_flagged_in_the_right_bar(tmp_path):
    midi = write_midi(tmp_path / "piece.mid")
    # In bar 3 the student plays the melody a whole tone too high.
    wrong = [(b, beat, p + 2 if b == 3 and p > 55 else p, n) for b, beat, p, n in PIECE]
    result = analyze_recording(synthesize(tmp_path / "take.wav", notes=wrong), midi)
    assert 3 in result.problem_bars, result
    assert kinds_in_bar(result, 3) & {"missed_or_wrong_note", "bar_mismatch"}, result.mistakes
    for bar in (1, 2, 4):
        assert "missed_or_wrong_note" not in kinds_in_bar(result, bar), result.mistakes


def test_hesitation_is_flagged(tmp_path):
    midi = write_midi(tmp_path / "piece.mid")
    result = analyze_recording(synthesize(tmp_path / "take.wav", bar_stretch={2: 2.0}), midi)
    assert "hesitation" in kinds_in_bar(result, 2), result.mistakes
    assert any("תיבה 2" in tip for tip in result.practice_suggestions), result.practice_suggestions


def test_slow_take_reports_tempo(tmp_path):
    midi = write_midi(tmp_path / "piece.mid")
    result = analyze_recording(synthesize(tmp_path / "take.wav", bpm=96), midi)  # 80% tempo
    assert 72 <= result.tempo_percent <= 88, result
    assert not any(m.kind == "hesitation" for m in result.mistakes), result.mistakes


def test_without_score_gives_basic_summary(tmp_path):
    result = analyze_recording(synthesize(tmp_path / "take.wav"))
    assert result.accuracy_percent is None
    assert "לא צורף תו" in result.summary


def test_partial_take_is_not_analysed_as_mistakes(tmp_path):
    midi = write_midi(tmp_path / "piece.mid")
    first_bar_only = [n for n in PIECE if n[0] == 1]
    result = analyze_recording(synthesize(tmp_path / "take.wav", notes=first_bar_only), midi)
    assert result.mistakes == []
    assert result.accuracy_percent is None
    assert "חלק" in result.summary
