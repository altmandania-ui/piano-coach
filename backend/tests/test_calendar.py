from datetime import datetime, timezone

from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.models import CalendarFeed, Lesson, ParentLink, Student, StudioSettings, User
from app.services.calendar_feed import build_feed, fold

from .conftest import enrolled_student

NOW = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)


def _unfold(ics: str) -> list[str]:
    return ics.replace("\r\n ", "").split("\r\n")


def _setup():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    s = Session(engine)
    noa, dan = Student(name="נועה"), Student(name="דן")
    teacher = User(email="t@x", name="מורה", role="teacher", password_hash="x")
    parent = User(email="p@x", name="אמא", role="parent", password_hash="x")
    s.add_all([noa, dan, teacher, parent, StudioSettings(address="הרצל 5, תל אביב", address_note="קומה 2")])
    s.commit()
    s.add_all([
        ParentLink(parent_user_id=parent.id, student_id=noa.id),
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 20, 16, 0)),  # winter: UTC+2
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 27, 16, 0), status="cancelled_early"),
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 13, 16, 0), status="done", learned="מינואט; תיבות 1–8"),
        Lesson(student_id=dan.id, starts_at=datetime(2026, 12, 21, 17, 0)),
    ])
    s.commit()
    return s, teacher, parent


def test_parent_feed_has_only_their_child_with_alerts_and_the_studio_address():
    s, _, parent = _setup()
    feed = CalendarFeed(user_id=parent.id, token="t", lesson_alarm_minutes=1440)
    lines = _unfold(build_feed(s, parent, feed, NOW))
    assert "DTSTART:20261220T140000Z" in lines  # 16:00 in Israel, winter
    assert "LOCATION:הרצל 5\\, תל אביב\\, קומה 2" in lines
    assert "SUMMARY:שיעור פסנתר" in lines  # one child: no need to name her
    assert not any("דן" in line for line in lines)
    assert "TRIGGER:-PT1440M" in lines
    assert "STATUS:CANCELLED" in lines and "SUMMARY:בוטל: שיעור פסנתר" in lines
    assert "DESCRIPTION:בשיעור: מינואט\; תיבות 1–8" in lines
    assert lines.count("BEGIN:VALARM") == 1  # only the upcoming lesson that is going ahead


def test_teacher_feed_names_every_student_and_has_no_practice_reminder():
    s, teacher, _ = _setup()
    feed = CalendarFeed(user_id=teacher.id, token="t", practice_days="0,1", practice_time="17:00", lesson_alarm_minutes=None)
    lines = _unfold(build_feed(s, teacher, feed, NOW))
    assert "SUMMARY:שיעור פסנתר: דן" in lines and "SUMMARY:שיעור פסנתר: נועה" in lines
    assert "BEGIN:VALARM" not in lines
    assert not any(line.startswith("RRULE:FREQ=WEEKLY") for line in lines)


def test_practice_reminder_repeats_weekly_in_israel_time():
    s, _, parent = _setup()
    feed = CalendarFeed(user_id=parent.id, token="t", practice_days="0,2,4", practice_time="17:30", lesson_alarm_minutes=None)
    lines = _unfold(build_feed(s, parent, feed, NOW))
    assert "RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH" in lines
    assert "DTSTART;TZID=Asia/Jerusalem:20261217T173000" in lines  # Wednesday now: first is Thursday
    assert "SUMMARY:זמן לתרגל פסנתר: נועה" in lines
    assert "TZID:Asia/Jerusalem" in lines


def test_long_hebrew_lines_fold_at_75_bytes_without_breaking_letters():
    line = "SUMMARY:" + "שיעור פסנתר ארוך מאוד " * 8
    folded = fold(line)
    parts = folded.split("\r\n")
    assert all(len(p.encode()) <= 75 for p in parts)
    assert folded.replace("\r\n ", "") == line


def test_link_settings_validation_and_reset(client, teacher):
    student_headers, _ = enrolled_student(client, teacher, "noa@example.com", "נועה")
    first = client.get("/api/calendar/settings", headers=student_headers).json()
    feed = client.get(first["feed_path"])
    assert feed.status_code == 200 and feed.headers["content-type"].startswith("text/calendar")
    assert feed.text.startswith("BEGIN:VCALENDAR")

    saved = client.put("/api/calendar/settings", headers=student_headers,
                       json={"lesson_alarm_minutes": 30, "practice_days": [4, 0, 4], "practice_time": "16:45"}).json()
    assert (saved["practice_days"], saved["practice_time"]) == ([0, 4], "16:45")
    assert client.put("/api/calendar/settings", headers=student_headers, json={"lesson_alarm_minutes": 7}).status_code == 422
    assert client.put("/api/calendar/settings", headers=student_headers, json={"practice_time": "25:00"}).status_code == 422

    new = client.post("/api/calendar/reset", headers=student_headers).json()
    assert new["feed_path"] != first["feed_path"]
    assert client.get(first["feed_path"]).status_code == 404  # old links stop working
    assert client.get("/api/calendar/settings").status_code == 401
    assert client.get("/api/calendar/settings", headers=teacher).json()["feed_path"] != new["feed_path"]
