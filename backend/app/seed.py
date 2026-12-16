"""Fill the app with a full, realistic demo studio, for trying it locally or showing it in class.

    uv run python -m app.seed            # add the demo if the database is empty
    uv run python -m app.seed --reset    # wipe everything and start the demo fresh

Every account's password is piano1234. The accounts are printed at the end and listed in docs/demo.md.
Recordings are real: each take is synthesized as piano audio and run through the same analyser the app uses.
"""

import json
import shutil
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlmodel import Session, SQLModel, select

from app import db, storage
from app.analysis import analyze_recording
from app.auth import hash_password
from app.models import (
    Assignment, AvailabilityWindow, Charge, Holiday, HomeworkTask, Lesson, Message, MessageRead, ParentLink, Payment,
    PracticeSession,
    ProgramItem, ScheduleSettings, Student, StudioSettings, TeacherHours, User, WeeklySlot,
)
from app.services import billing
from app.services.timetable import generate_year

PASSWORD = "piano1234"
TEACHER_EMAIL = "teacher@example.com"
DEMO_DIR_NAME = "demo"
H = 60  # minutes in an hour
ISRAEL = ZoneInfo("Asia/Jerusalem")

# Weekdays as the timetable stores them: 0=Sunday … 4=Thursday.
SUN, MON, TUE, WED, THU = range(5)

# ---------- pieces: 4 bars of 4/4, as (bar, beat, pitch, beats). Right hand from middle C up, left hand below. ----------


def _piece(right: list[list[int]], left: list[list[tuple[int, int]]]) -> list[tuple[int, int, int, int]]:
    notes = [(bar, beat, p, 1) for bar, bar_notes in enumerate(right, 1) for beat, p in enumerate(bar_notes)]
    notes += [(bar, beat, p, length) for bar, bar_notes in enumerate(left, 1)
              for beat, (p, length) in zip([0, 2], bar_notes)]
    return notes


PIECES = {
    "c_major": dict(
        title="מנגינה בדו מז'ור", bpm=80,
        notes=_piece([[60, 62, 64, 65], [67, 65, 64, 62], [64, 65, 67, 69], [67, 64, 62, 60]],
                     [[(48, 4)], [(43, 4)], [(48, 4)], [(43, 2), (48, 2)]]),
        notes_text="יד ימין: דו רה מי פה | סול פה מי רה | מי פה סול לה | סול מי רה דו. יד שמאל: דו, סול, דו, סול-דו.",
    ),
    "a_minor": dict(
        title="ריקוד בלה מינור", bpm=90,
        notes=_piece([[69, 71, 72, 74], [76, 74, 72, 71], [72, 71, 69, 68], [69, 64, 69, 69]],
                     [[(45, 4)], [(40, 4)], [(45, 4)], [(40, 2), (45, 2)]]),
        notes_text="שימו לב לסול דיאז בתיבה 3. יד שמאל רכה, יד ימין שרה.",
    ),
    "g_major": dict(
        title="מרש בסול מז'ור", bpm=100,
        notes=_piece([[67, 71, 74, 71], [72, 76, 74, 72], [71, 74, 72, 69], [67, 66, 67, 67]],
                     [[(43, 4)], [(48, 4)], [(50, 4)], [(43, 2), (43, 2)]]),
        notes_text="קצב צועד ויציב. פה דיאז בתיבה 4. לספור בקול בפעם הראשונה.",
    ),
}


@dataclass
class Take:
    """One practice recording: which bars get wrong notes, where the student hesitates, and how fast."""
    days_ago: int
    wrong_bars: tuple[int, ...] = ()
    slow_bars: dict[int, float] = field(default_factory=dict)  # {bar: stretch}
    speed: float = 1.0  # 0.8 = 80% of the score's tempo


@dataclass
class DemoStudent:
    name: str
    level: str
    age: int
    parent_name: str | None
    parent_phone: str | None
    notes: str | None
    lesson_minutes: int
    available: list[tuple[int, int, int]]  # (weekday, from hour, to hour) the family can do
    slot: tuple[int, int] | None = None  # the approved weekly lesson: (weekday, hour). None = not placed yet
    lessons: list[tuple[str, str, str | None]] = field(default_factory=list)  # (status, learned, private note)
    homework: list[tuple[str, int, int]] = field(default_factory=list)  # (title, goal, done)
    programme: list[tuple[str, str, str, str]] = field(default_factory=list)  # (title, kind, term, status)
    piece: str | None = None
    takes: list[Take] = field(default_factory=list)
    email: str | None = None  # the student's own login, if they have signed up
    lesson_price: int | None = None  # ₪; None = the studio's default
    owes: int = 0  # what the family still owes after the payments the demo records (negative: paid ahead)
    parent_email: str | None = None


DONE, LATE, TEACHER_OFF = "done", "cancelled_late", "cancelled_by_teacher"

STUDENTS = [
    DemoStudent(
        "נועה כהן", "שנה שנייה", 10, "רונית כהן", "050-1234567",
        "אוהבת לנגן שירים מסרטים. עובדים על קריאת תווים ועל יד שמאל.", lesson_minutes=45,
        available=[(SUN, 15, 18), (TUE, 16, 18)], slot=(SUN, 16),
        email="noa@example.com", parent_email="parent@example.com", piece="c_major", owes=150,
        lessons=[
            (DONE, "סולם דו מז'ור בשתי ידיים, שתי אוקטבות.", None),
            (DONE, "התחלנו את המנגינה בדו מז'ור: תיבות 1–2, יד ימין.", None),
            (LATE, "", "ביטלו בבוקר של השיעור, חולה."),
            (DONE, "תיבות 3–4. עבדנו על יד שמאל רגועה ועל ספירה בקול.", "תיבה 3 ממהרת. להקשיב בהקלטה."),
            (DONE, "המנגינה כולה בידיים נפרדות. סולם סול מז'ור.", None),
            (DONE, "המנגינה בשתי ידיים בקצב איטי. התחלנו קריאה במפתח פה.", "התקדמות יפה. לשבח מול ההורים."),
        ],
        homework=[("סולם סול מז'ור, שתי ידיים", 3, 3), ("תיבות 3–4, יד ימין, לאט", 3, 2),
                  ("המנגינה כולה, בקצב 60", 2, 0), ("כרטיסיות תווים במפתח פה", 5, 4)],
        programme=[("מנגינה בדו מז'ור", "piece", "סמסטר א", "in_progress"),
                   ("סולמות עם דיאז אחד", "technique", "סמסטר א", "done"),
                   ("קריאת תווים במפתח פה", "theory", "סמסטר א", "in_progress"),
                   ("ריקוד בלה מינור", "piece", "סמסטר ב", "planned"),
                   ("קונצרט סוף שנה", "performance", "סמסטר ב", "planned")],
        takes=[Take(20, wrong_bars=(3, 4), slow_bars={3: 1.7}, speed=0.75),
               Take(13, wrong_bars=(3,), slow_bars={3: 1.4}, speed=0.85),
               Take(6, wrong_bars=(3,), speed=0.95),
               Take(1)],
    ),
    DemoStudent(
        "דן לוי", "מתחיל/ה", 8, "יעל לוי", "052-7654321",
        "התחיל השנה. אנרגטי, אוהב לנגן מהר. לעבוד על ישיבה נכונה.", lesson_minutes=30,
        available=[(MON, 15, 17), (WED, 15, 17)], slot=(MON, 15),
        email="dan@example.com", parent_email="yael@example.com", piece="c_major", lesson_price=110, owes=220,
        lessons=[
            (DONE, "הכרות עם הפסנתר: אוקטבות, דו אמצעי, אצבעות 1–5.", None),
            (DONE, "חמשת התווים הראשונים ביד ימין. שיר קצר על דו-רה-מי.", "קשה לו לשבת בשקט. שיעורים קצרים יותר?"),
            (DONE, "יד שמאל: דו וסול. ספירה עד 4.", None),
            (TEACHER_OFF, "", "המורה בהשתלמות."),
            (DONE, "התחלנו את המנגינה בדו מז'ור, תיבות 1–2.", None),
        ],
        homework=[("חמש אצבעות, יד ימין, לאט", 5, 5), ("תיבות 1–2, יד ימין", 3, 1),
                  ("לשבת ישר: 5 דקות לפני כל תרגול", 3, 2)],
        programme=[("תנוחת יד וישיבה", "technique", "עד חנוכה", "in_progress"),
                   ("מנגינה בדו מז'ור", "piece", "סמסטר א", "in_progress"),
                   ("קריאת תווים במפתח סול", "theory", "סמסטר א", "planned"),
                   ("הופעה לכיתה", "performance", "סמסטר ב", "planned")],
        takes=[Take(9, wrong_bars=(2, 3, 4), slow_bars={2: 1.5, 4: 1.5}, speed=0.7),
               Take(2, wrong_bars=(3,), slow_bars={4: 1.3}, speed=0.8)],
    ),
    DemoStudent(
        "מאיה לוי", "שנה שלישית", 12, "יעל לוי", "052-7654321",
        "אחות של דן. מנגנת יפה מהתווים, רוצה לנסות לנגן מהשמיעה.", lesson_minutes=45,
        available=[(MON, 15, 18)], slot=(MON, 16),
        email="maya@example.com", parent_email="yael@example.com", piece="a_minor", owes=150,
        lessons=[
            (DONE, "ריקוד בלה מינור: תיבות 1–2, דינמיקה פיאנו-פורטה.", None),
            (DONE, "סולם לה מינור הרמוני. סול דיאז בתיבה 3.", "שוכחת את הדיאז. לסמן בעיפרון."),
            (DONE, "הריקוד כולו בשתי ידיים. ניגון מהשמיעה: מנגינה של שיר ילדים.", None),
            (DONE, "פדל ימני: מתי לוחצים ומתי משחררים.", None),
        ],
        homework=[("סולם לה מינור הרמוני", 3, 3), ("תיבה 3 עם סול דיאז, 5 פעמים נכון", 5, 3),
                  ("הריקוד כולו, עם פדל", 2, 1)],
        programme=[("ריקוד בלה מינור", "piece", "סמסטר א", "in_progress"),
                   ("סולמות מינור", "technique", "סמסטר א", "in_progress"),
                   ("ניגון מהשמיעה", "theory", "סמסטר ב", "planned"),
                   ("קונצרט סוף שנה", "performance", "סמסטר ב", "planned")],
        takes=[Take(15, wrong_bars=(3,), slow_bars={3: 1.3}, speed=0.85),
               Take(8, wrong_bars=(3,), speed=0.9),
               Take(3, speed=1.0)],
    ),
    DemoStudent(
        "איתי מזרחי", "מתקדם/ת", 14, "אבי מזרחי", "054-2223344",
        "מתכונן לרסיטל בסוף השנה. עובד לבד הרבה, צריך עזרה בקצב.", lesson_minutes=60,
        available=[(TUE, 16, 19)], slot=(TUE, 17),
        email="itay@example.com", piece="g_major", lesson_price=200, owes=-200,
        lessons=[
            (DONE, "בחירת יצירות לרסיטל. מרש בסול מז'ור כיצירת פתיחה.", None),
            (DONE, "מרש: קצב צועד, מטרונום על 80.", "נוטה להאיץ בתיבה 2."),
            (DONE, "מרש במטרונום 92. עבודה על סיום חזק בתיבה 4.", None),
            (LATE, "", "שכח. לדבר על זה."),
            (DONE, "ניגון מול קהל קטן: נגן למשפחה ותספר לי איך היה.", None),
        ],
        homework=[("מרש במטרונום 92", 4, 4), ("מרש במטרונום 100", 4, 1),
                  ("להקליט ניגון מלא ולשלוח", 1, 0)],
        programme=[("מרש בסול מז'ור", "piece", "סמסטר א", "in_progress"),
                   ("סולמות בכל המפתחות", "technique", "סמסטר א", "in_progress"),
                   ("הרמוניה: אקורדים בסיסיים", "theory", "סמסטר א", "done"),
                   ("רסיטל סוף שנה", "performance", "סמסטר ב", "planned")],
        takes=[Take(18, wrong_bars=(2,), speed=0.8), Take(11, speed=0.9), Take(4, speed=1.0)],
    ),
    DemoStudent(
        "תמר ביטון", "מתקדם/ת", 16, "סיגל ביטון", "053-9988776",
        "בגרות במוזיקה בשנה הבאה. רצינית מאוד, לפעמים לחוצה לפני הופעות.", lesson_minutes=60,
        available=[(WED, 17, 20)], slot=(WED, 18),
        email="tamar@example.com", parent_email="sigal@example.com", piece="a_minor", lesson_price=200,
        lessons=[
            (DONE, "תוכנית הבגרות: שלוש יצירות מתקופות שונות.", None),
            (DONE, "ריקוד בלה מינור כתרגיל קריאה מהדף.", "קוראת מהר מאוד. לתת חומר קשה יותר."),
            (DONE, "טכניקה: ארפג'ים בלה מינור ובדו מז'ור.", None),
            (DONE, "עבודה על התמודדות עם לחץ: ניגון פעמיים ברצף בלי לעצור.", None),
        ],
        homework=[("ארפג'ים, שתי ידיים", 4, 3), ("ניגון ברצף בלי לעצור, פעמיים ביום", 6, 4)],
        programme=[("יצירה מהתקופה הבארוקית", "piece", "סמסטר א", "in_progress"),
                   ("יצירה רומנטית", "piece", "סמסטר ב", "planned"),
                   ("ארפג'ים", "technique", "סמסטר א", "in_progress"),
                   ("בגרות: הרמוניה ופיתוח שמיעה", "theory", "כל השנה", "in_progress"),
                   ("מבחן בגרות מעשי", "performance", "סמסטר ב", "planned")],
        takes=[Take(10, speed=0.95), Take(5, speed=1.0)],
    ),
    DemoStudent(
        "יואב פרץ", "שנה ראשונה", 11, "מירב פרץ", "050-5566778",
        "אוהב מוזיקת משחקי מחשב. מוטיבציה עולה כשהוא בוחר את השירים.", lesson_minutes=45,
        available=[(THU, 15, 18)], slot=(THU, 16),
        email="yoav@example.com", parent_email="merav@example.com", piece="g_major", owes=300,
        lessons=[
            (DONE, "קריאת תווים: סול, לה, סי ביד ימין.", None),
            (DONE, "מרש בסול מז'ור, תיבות 1–2, ידיים נפרדות.", None),
            (DONE, "תיבות 3–4. פה דיאז.", "לא תרגל השבוע. לשאול מה קרה."),
        ],
        homework=[("תיבות 1–2, יד ימין", 3, 3), ("תיבות 3–4, יד ימין", 3, 0)],
        programme=[("מרש בסול מז'ור", "piece", "סמסטר א", "in_progress"),
                   ("שיר לבחירתו", "piece", "סמסטר ב", "planned"),
                   ("קריאת תווים", "theory", "סמסטר א", "in_progress")],
        takes=[Take(12, wrong_bars=(3, 4), slow_bars={3: 1.6}, speed=0.7)],
    ),
    DemoStudent(
        "עומר שפירא", "שנה ראשונה", 9, "דנה שפירא", "058-1112233",
        "ביישן בהתחלה. עובד טוב עם מדבקות ופרסים קטנים.", lesson_minutes=30,
        available=[(SUN, 17, 19)], slot=(SUN, 17),
        lessons=[
            (DONE, "חמש אצבעות בשתי ידיים. שיר קצר בדו מז'ור.", None),
            (DONE, "קצב: רבע וחצי. מחיאות כפיים לפני הנגינה.", None),
        ],
        homework=[("שיר קצר, שתי ידיים", 3, 2)],
        programme=[("מנגינה בדו מז'ור", "piece", "סמסטר א", "planned"),
                   ("קצב וספירה", "theory", "סמסטר א", "in_progress")],
    ),
    DemoStudent(
        "ליה גולן", "שנה שנייה", 13, "אורית גולן", "052-4455667",
        "חזרה ללמוד אחרי הפסקה של שנה. רוצה לנגן שירים ישראליים.", lesson_minutes=45,
        available=[(TUE, 15, 17)], slot=(TUE, 16),
        lessons=[(DONE, "חזרה על סולמות. בחירת שיר ישראלי לעבודה.", "לבנות בחזרה ביטחון. להתחיל קל.")],
        homework=[("סולם דו מז'ור ולה מינור", 3, 1)],
        programme=[("שיר ישראלי בעיבוד קל", "piece", "סמסטר א", "in_progress")],
    ),
    # Just onboarded: no lessons, nobody signed up yet, and no slot in the timetable.
    # In the demo, press "build timetable" to watch her get placed in her available hours.
    DemoStudent("שירה אברהם", "מתחיל/ה", 7, "משה אברהם", "054-7778899",
                "שיעור ראשון בקרוב. אמא מנגנת, יש פסנתר בבית.", lesson_minutes=30,
                available=[(WED, 15, 17), (THU, 14, 16)]),
]


def _wrong_notes(notes, wrong_bars):
    """Play the right hand a tone too high on beats 2 and 4 of the given bars."""
    return [(bar, beat, p + 2 if bar in wrong_bars and p >= 60 and beat in (1, 3) else p, n)
            for bar, beat, p, n in notes]


def _past_lessons(weekday: int, hour: int, count: int, today: date) -> list[datetime]:
    """The last `count` weekly lessons strictly before today, oldest first. weekday: 0=Sunday."""
    py_weekday = (weekday + 6) % 7  # ours: Sunday=0 -> Python: Monday=0
    last = today - timedelta(days=(today.weekday() - py_weekday) % 7 or 7)
    last_dt = datetime.combine(last, datetime.min.time()).replace(hour=hour)
    return [last_dt - timedelta(weeks=count - 1 - i) for i in range(count)]


HANDS = ("יד ימין", "יד שמאל", "שתי ידיים")


def _homework_details(title: str) -> tuple[str | None, str]:
    """The hand and the teacher's directions for a demo homework step, guessed from its title."""
    hand = next((h for h in HANDS if h in title), None if "כרטיסיות" in title else "שתי ידיים")
    if "כרטיסיות" in title:
        directions = "חמש דקות ביום: אומרים את שם התו בקול לפני שהופכים את הכרטיסייה. תווים שקשים שמים בצד וחוזרים אליהם בסוף."
    elif "סולם" in title or "ארפג" in title:
        directions = "שימו לב לאצבוע: האגודל עובר מתחת בלי לקפוץ. כל התווים באותה עוצמה, ובלי למהר בירידה."
    elif "לאט" in title:
        directions = "נגנו לאט מאוד וספרו בקול. רק כשזה יוצא נקי שלוש פעמים ברצף, מעלים מעט את הקצב."
    elif "מטרונום" in title or "בקצב" in title:
        directions = "הפעילו מטרונום על הקצב שכתוב. אם נתקעים, לא עוצרים לתקן: ממשיכים עם הדופק וחוזרים לתיבה אחר כך."
    else:
        directions = "נגנו בריכוז ובלי למהר. עדיף מעט חזרות נקיות מהרבה חזרות מהירות. הקליטו חזרה אחת באפליקציה."
    return hand, directions


def _record(session: Session, student: Student, assignment: Assignment, piece: dict, take: Take,
            now: datetime, homework_id: int | None = None) -> None:
    from app.analysis.synth import synthesize  # dev-only helper that renders notes to piano-like audio

    path = storage.UPLOAD_DIR / DEMO_DIR_NAME / f"take-{student.id}-{take.days_ago}.wav"
    synthesize(path, notes=_wrong_notes(piece["notes"], take.wrong_bars), bpm=piece["bpm"] * take.speed,
               bar_stretch=take.slow_bars)
    result = analyze_recording(path, Path(assignment.reference_midi_path))
    data = result.to_dict()
    session.add(PracticeSession(
        student_id=student.id, assignment_id=assignment.id, homework_id=homework_id, audio_path=str(path),
        status="analyzed",
        summary=result.summary, mistakes_json=json.dumps(data["mistakes"]), analysis_json=json.dumps(data),
        accuracy_percent=result.accuracy_percent, tempo_percent=result.tempo_percent,
        duration_seconds=result.duration_seconds,
        created_at=(now - timedelta(days=take.days_ago)).replace(hour=19, minute=0, tzinfo=ISRAEL),
    ))


def _school_year(session: Session, today: date) -> None:
    """Teacher hours, the school year and its holidays. Holiday dates are examples, not an official calendar."""
    year = today.year if today.month >= 9 else today.year - 1
    session.add_all([TeacherHours(weekday=d, start_min=14 * H, end_min=20 * H) for d in (SUN, MON, TUE, WED, THU)])
    session.add(ScheduleSettings(id=1, year_start=date(year, 9, 1), year_end=date(year + 1, 6, 20), buffer_minutes=0))
    session.add_all([
        Holiday(name="חופשת חנוכה (לדוגמה)", start_date=date(year, 12, 27), end_date=date(year + 1, 1, 2)),
        Holiday(name="חופשת פסח (לדוגמה)", start_date=date(year + 1, 4, 18), end_date=date(year + 1, 4, 30)),
    ])


def _money(session: Session, today: date) -> int:
    """Charge every held lesson and late cancellation, then record payments so each family ends on its `owes`."""
    session.add(StudioSettings(id=1, default_lesson_price=150, address="רחוב הכינור 12, רמת גן",
                               address_note="קומה 2, הדלת השמאלית. חניה ברחוב."))
    session.flush()
    for lesson in session.exec(select(Lesson)).all():
        billing.sync_charge(session, lesson)
    session.flush()

    made = 0
    methods = ["bit", "transfer", "cash"]
    for i, family in enumerate(billing.families(session)):
        specs = [s for s in STUDENTS if s.name in {st.name for st in family.students}]
        charged = sum(session.exec(select(Charge.amount).where(Charge.student_id.in_(family.student_ids))).all())
        to_pay = charged - sum(s.owes for s in specs)
        # Usually paid in two parts: one a month ago, the rest more recently.
        parts = [to_pay] if to_pay < 300 else [to_pay - to_pay // 2, to_pay // 2]
        for k, amount in enumerate(parts):
            if amount <= 0:
                continue
            session.add(Payment(student_id=family.student_ids[0], amount=amount, method=methods[(i + k) % 3],
                                paid_on=today - timedelta(days=30 - 20 * k),
                                note="תשלום על נובמבר" if k == 0 and len(parts) > 1 else None))
            made += 1
    return made


# (student, sender email, text, minutes ago, read by the others?)
CONVERSATIONS = [
    ("נועה כהן", TEACHER_EMAIL, "נועה התקדמה מאוד השבוע. ההקלטה האחרונה הייתה בלי טעויות!", 5 * 24 * 60, True),
    ("נועה כהן", "parent@example.com", "תודה רבה! היא מתרגלת כל ערב אחרי שיעורי הבית.", 5 * 24 * 60 - 40, True),
    ("נועה כהן", "parent@example.com", "שאלה: יש שיעורים בחופשת חנוכה?", 90, False),
    ("דן לוי", "yael@example.com", "דן חולה מאז אתמול. כדאי שנבטל את השיעור של יום שני?", 26 * 60, True),
    ("דן לוי", TEACHER_EMAIL, "רפואה שלמה! אפשר לבטל באפליקציה עד יום ראשון בלי חיוב.", 25 * 60, True),
    ("איתי מזרחי", "itay@example.com", "הקלטתי את המרש במטרונום 100. תוכלי להקשיב לפני השיעור?", 120, False),
    ("תמר ביטון", TEACHER_EMAIL, "תמר, היום נעבוד על היצירה הבארוקית. תביאי את התווים.", 2 * 24 * 60, True),
    ("תמר ביטון", "tamar@example.com", "בסדר, אביא 🙂", 2 * 24 * 60 - 30, True),
]


def _messages(session: Session, now: datetime) -> int:
    users = {u.email: u for u in session.exec(select(User)).all()}
    students = {s.name: s for s in session.exec(select(Student)).all()}
    read_upto: dict[int, int] = {}  # student id -> last message everyone has read
    for name, email, body, minutes_ago, read in CONVERSATIONS:
        message = Message(student_id=students[name].id, sender_id=users[email].id, body=body,
                          created_at=(now - timedelta(minutes=minutes_ago)).replace(tzinfo=ISRAEL))
        session.add(message)
        session.flush()
        if read:
            read_upto[message.student_id] = message.id
    links = session.exec(select(ParentLink)).all()
    for student_id, last in read_upto.items():
        readers = {users[TEACHER_EMAIL].id} | {l.parent_user_id for l in links if l.student_id == student_id} | {
            u.id for u in users.values() if u.student_id == student_id}
        session.add_all([MessageRead(user_id=r, student_id=student_id, last_read_id=last) for r in readers])
    return len(CONVERSATIONS)


def _moods(session: Session) -> int:
    """A face on most days with a recording, so the family's month calendar has something to show."""
    from app.models import MOODS, PracticeMood, PracticeSession
    from app.services.week import _local_day

    session.flush()
    days = {(r.student_id, _local_day(r.created_at)) for r in session.exec(select(PracticeSession))}
    marked = 0
    for i, (student_id, day) in enumerate(sorted(days)):
        if i % 5 == 4:
            continue  # some days the child doesn't mark: those stay empty
        session.add(PracticeMood(student_id=student_id, day=day, mood=MOODS[(student_id * 3 + day.toordinal()) % len(MOODS)]))
        marked += 1
    return marked


def build_demo(session: Session, now: datetime | None = None, with_recordings: bool = True) -> dict[str, int]:
    """Add the demo studio to an empty database. Returns counts of what was made."""
    from app.analysis.synth import write_midi

    now = now or datetime.now()
    today = now.date()
    demo_dir = storage.UPLOAD_DIR / DEMO_DIR_NAME
    demo_dir.mkdir(parents=True, exist_ok=True)
    pw = hash_password(PASSWORD)
    counts = {"students": 0, "past_lessons": 0, "homework": 0, "programme": 0, "recordings": 0}

    session.add(User(email=TEACHER_EMAIL, name="מיכל המורה", role="teacher", password_hash=pw))
    _school_year(session, today)
    parents: dict[str, User] = {}

    for spec in STUDENTS:
        student = Student(name=spec.name, level=spec.level, age=spec.age, parent_name=spec.parent_name,
                          parent_phone=spec.parent_phone, notes=spec.notes, lesson_minutes=spec.lesson_minutes,
                          lesson_price=spec.lesson_price)
        session.add(student)
        session.flush()
        counts["students"] += 1

        if spec.email:
            session.add(User(email=spec.email, name=spec.name, role="student", student_id=student.id, password_hash=pw))
        if spec.parent_email:
            if spec.parent_email not in parents:
                parents[spec.parent_email] = User(email=spec.parent_email, name=spec.parent_name, role="parent",
                                                  password_hash=pw)
                session.add(parents[spec.parent_email])
                session.flush()
            session.add(ParentLink(parent_user_id=parents[spec.parent_email].id, student_id=student.id))

        session.add_all([AvailabilityWindow(student_id=student.id, weekday=d, start_min=a * H, end_min=b * H)
                         for d, a, b in spec.available])
        if spec.slot:
            session.add(WeeklySlot(student_id=student.id, weekday=spec.slot[0], start_min=spec.slot[1] * H,
                                   duration=spec.lesson_minutes, locked=False))

        # Past lessons on the student's weekly slot. Future lessons come from the timetable below.
        lessons = []
        if spec.slot:
            for when, (status, learned, private) in zip(
                    _past_lessons(*spec.slot, len(spec.lessons), today), spec.lessons):
                lesson = Lesson(student_id=student.id, starts_at=when, duration_minutes=spec.lesson_minutes,
                                status=status, learned=learned or None, private_note=private)
                session.add(lesson)
                lessons.append(lesson)
            session.flush()
        counts["past_lessons"] += len(lessons)

        done_lessons = [l for l in lessons if l.status == DONE]
        tasks = []
        for i, (title, goal, done) in enumerate(spec.homework):
            # Older steps hang off earlier lessons, the newest ones off the latest lesson.
            lesson = done_lessons[max(0, len(done_lessons) - len(spec.homework) + i)] if done_lessons else None
            hand, directions = _homework_details(title)
            # Due at the next weekly lesson after the one it was given in.
            due = lesson.starts_at + timedelta(weeks=1) if lesson else datetime.combine(
                today + timedelta(days=7), datetime.min.time()).replace(hour=16)
            task = HomeworkTask(student_id=student.id, lesson_id=lesson.id if lesson else None, title=title,
                                hand=hand, directions=directions, due_at=due,
                                goal_reps=goal, done_reps=done, completed=done >= goal)
            session.add(task)
            tasks.append(task)
        session.flush()
        counts["homework"] += len(spec.homework)

        for i, (title, kind, term, status) in enumerate(spec.programme):
            session.add(ProgramItem(student_id=student.id, title=title, kind=kind, term=term, status=status,
                                    position=i))
        counts["programme"] += len(spec.programme)

        if spec.piece:
            piece = PIECES[spec.piece]
            midi_name = f"{spec.piece}.mid"
            write_midi(demo_dir / midi_name, notes=piece["notes"], bpm=piece["bpm"])
            assignment = Assignment(student_id=student.id, piece_title=piece["title"], notes=piece["notes_text"],
                                    reference_midi_path=str(demo_dir / midi_name))
            session.add(assignment)
            session.flush()
            # The newest take was made while working on the first open homework step.
            open_task = next((t for t in tasks if not t.completed), None)
            if open_task:
                open_task.assignment_id = assignment.id
            if with_recordings:
                for k, take in enumerate(spec.takes):
                    homework_id = open_task.id if open_task and k == len(spec.takes) - 1 else None
                    _record(session, student, assignment, piece, take, now, homework_id)
                    counts["recordings"] += 1
                    print(f"  recording: {spec.name}, {take.days_ago} days ago", flush=True)

    counts["payments"] = _money(session, today)
    counts["messages"] = _messages(session, now)
    counts["moods"] = _moods(session)
    session.commit()
    counts["upcoming_lessons"] = generate_year(session, today)  # the rest of the year, from the weekly timetable
    return counts


def reset(engine=None) -> None:
    """Delete all data and the demo audio files."""
    SQLModel.metadata.drop_all(engine or db.engine)
    shutil.rmtree(storage.UPLOAD_DIR / DEMO_DIR_NAME, ignore_errors=True)


def main(argv: list[str]) -> None:
    if "--reset" in argv:
        reset()
        print("Database cleared.")
    db.init_db()
    with Session(db.engine) as session:
        if session.exec(select(User)).first():
            print("The database already has data. Run with --reset to replace it with the demo.")
            return
        print("Creating the demo studio (the recordings take a little while)…")
        counts = build_demo(session)
    print(f"Done: {counts['students']} students, {counts['past_lessons']} past lessons, "
          f"{counts['upcoming_lessons']} upcoming lessons, {counts['homework']} homework steps, "
          f"{counts['programme']} programme items, {counts['recordings']} analysed recordings, "
          f"{counts['payments']} payments, {counts['messages']} messages.")
    print(f"\nPassword for every account: {PASSWORD}")
    print(f"  teacher   {TEACHER_EMAIL}")
    for spec in STUDENTS:
        if spec.email:
            print(f"  student   {spec.email:<22} {spec.name}")
    for email in dict.fromkeys(s.parent_email for s in STUDENTS if s.parent_email):
        kids = ", ".join(s.name for s in STUDENTS if s.parent_email == email)
        print(f"  parent    {email:<22} {kids}")


if __name__ == "__main__":
    main(sys.argv[1:])
