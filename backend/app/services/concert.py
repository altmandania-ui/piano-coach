"""Concert practice: one run-through of a piece, as if on stage, judged for performance readiness.

Ordinary practice asks "which bars need work?". A performance asks something else: did you get
to the end, did you keep going after a slip, and did the pulse hold? Those weigh more here than
a perfect note count, because on stage the audience forgives a wrong note but notices a stop.
"""

from typing import TypedDict

READY = 85  # readiness score for "ready for the stage"
ALMOST = 65


class Check(TypedDict):
    key: str
    label: str
    ok: bool
    detail: str


class Readiness(TypedDict):
    score: int
    level: str  # ready | almost | not_yet | no_score
    headline: str
    checks: list[Check]
    next_step: str


def _bars(bars: list[int]) -> str:
    return ("תיבה " if len(bars) == 1 else "תיבות ") + ", ".join(map(str, bars))


def readiness(analysis: dict) -> Readiness:
    """Score a concert run-through from the ordinary analysis of the recording."""
    if analysis.get("accuracy_percent") is None:
        partial = bool(analysis.get("partial"))
        return Readiness(
            score=0, level="no_score" if not partial else "not_yet",
            headline="ההופעה נקטעה באמצע" if partial else "אין תווים לבדוק מולם",
            checks=[], next_step=("בהופעה מנגנים מההתחלה ועד הסוף. נסו שוב, וגם אם יש טעות, המשיכו לנגן."
                                  if partial else "בקשו מהמורה לצרף את התווים של היצירה, ואז אפשר לקבל ציון מוכנות."),
        )

    mistakes = analysis.get("mistakes") or []
    stops = sorted({m["bar"] for m in mistakes if m["kind"] == "hesitation" and m.get("bar")})
    rushed = sorted({m["bar"] for m in mistakes if m["kind"] == "rushing" and m.get("bar")})
    accuracy = float(analysis["accuracy_percent"])
    tempo = analysis.get("tempo_percent")
    tempo = float(tempo) if tempo is not None else None  # the analyser may hand over numpy numbers
    steady_tempo = tempo is not None and 85 <= tempo <= 115

    checks: list[Check] = [
        Check(key="finish", label="ניגנת עד הסוף", ok=True, detail="היצירה נוגנה מההתחלה ועד הסוף."),
        Check(key="flow", label="המשכת לנגן בלי לעצור", ok=not stops,
              detail="הנגינה זרמה לכל אורך היצירה." if not stops else f"היו עצירות או האטות ב{_bars(stops)}."),
        Check(key="notes", label="התווים", ok=accuracy >= 90,
              detail=f"כ-{accuracy:.0f}% מהתווים נשמעו נכון."),
        Check(key="pulse", label="דופק יציב", ok=steady_tempo and not rushed,
              detail=(f"הקצב היה {tempo:.0f}% מהקצב הכתוב" if tempo else "לא נמדד קצב")
              + (f", והאצה ב{_bars(rushed)}." if rushed else ".")),
    ]

    # Keeping going matters most on stage, then the notes, then the pulse.
    flow_points = max(0, 30 - 10 * len(stops))
    note_points = 30 * max(0.0, min(1.0, (accuracy - 50) / 45))
    pulse_points = (10 if steady_tempo else 4) + (5 if not rushed else 0)
    score = round(25 + flow_points + note_points + pulse_points)

    if stops:
        next_step = (f"תרגלו \"להמשיך הלאה\": נגנו את {_bars(stops)} ואם משהו משתבש, אל תעצרו. "
                     "דלגו לפעמה הבאה והמשיכו. זה הכישור הכי חשוב על הבמה.")
    elif accuracy < 90:
        problem = analysis.get("problem_bars") or []
        next_step = (f"תרגלו לאט את {_bars(problem)}, ואחר כך עשו עוד ריצת הופעה." if problem
                     else "תרגלו את היצירה לאט, ואחר כך עשו עוד ריצת הופעה.")
    elif not steady_tempo or rushed:
        next_step = "נגנו את היצירה עם מטרונום פעם אחת, ואז עוד ריצת הופעה בלי מטרונום ושמרו על אותו דופק."
    else:
        next_step = "מוכנים! עכשיו נגנו את היצירה מול קהל קטן: המשפחה, חברים או שיחת וידאו."

    level = "ready" if score >= READY else "almost" if score >= ALMOST else "not_yet"
    headline = {"ready": "מוכן/ה לבמה", "almost": "כמעט שם", "not_yet": "עוד לא, אבל בדרך"}[level]
    return Readiness(score=score, level=level, headline=headline, checks=checks, next_step=next_step)
