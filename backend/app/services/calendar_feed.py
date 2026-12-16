"""An iCalendar (.ics) feed: lessons with alerts, and a weekly practice reminder.

Phones (Apple Calendar, Google Calendar) subscribe to the link and refresh it themselves.
Lessons are written in UTC; the practice reminder repeats weekly, so it is written in
Israel time with the time zone's daylight-saving rules, to stay at 17:30 all year.
"""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlmodel import Session, select

from app.auth import visible_student_ids
from app.models import CalendarFeed, Lesson, Student, User
from app.services.billing import studio_settings

ISRAEL = ZoneInfo("Asia/Jerusalem")
DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]

# Israel: summer time from the Friday before the last Sunday of March, to the last Sunday of October.
VTIMEZONE = """BEGIN:VTIMEZONE
TZID:Asia/Jerusalem
BEGIN:DAYLIGHT
TZOFFSETFROM:+0200
TZOFFSETTO:+0300
TZNAME:IDT
DTSTART:19700327T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=FR;BYMONTHDAY=23,24,25,26,27,28,29
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0300
TZOFFSETTO:+0200
TZNAME:IST
DTSTART:19701025T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE"""


def escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")


def fold(line: str) -> str:
    """Lines longer than 75 bytes continue on the next line after a space; never split a Hebrew letter."""
    out, current = [], b""
    for ch in line:
        b = ch.encode()
        if len(current) + len(b) > (75 if not out else 74):
            out.append(current.decode())
            current = b""
        current += b
    out.append(current.decode())
    return "\r\n ".join(out)


def _utc(local: datetime) -> str:
    return local.replace(tzinfo=ISRAEL).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _alarm(minutes: int, text: str) -> list[str]:
    return ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{escape(text)}", f"TRIGGER:-PT{minutes}M" if minutes else "TRIGGER:PT0M", "END:VALARM"]


def build_feed(session: Session, user: User, feed: CalendarFeed, now: datetime) -> str:
    stamp = now.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    studio = studio_settings(session)
    location = ", ".join(x for x in (studio.address, studio.address_note) if x)

    allowed = visible_student_ids(session, user)
    query = select(Lesson).where(Lesson.starts_at >= now.astimezone(ISRAEL).replace(tzinfo=None) - timedelta(days=30),
                                 Lesson.starts_at <= now.astimezone(ISRAEL).replace(tzinfo=None) + timedelta(days=180))
    if allowed is not None:
        query = query.where(Lesson.student_id.in_(allowed or {-1}))
    lessons = session.exec(query.order_by(Lesson.starts_at)).all()
    names = {s.id: s.name for s in session.exec(select(Student)).all()}
    several = allowed is None or len(allowed) > 1  # say whose lesson it is when there could be doubt

    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pipo//Piano lessons//HE", "CALSCALE:GREGORIAN",
             "METHOD:PUBLISH", f"X-WR-CALNAME:{escape('פיפו: שיעורי פסנתר')}", "X-WR-TIMEZONE:Asia/Jerusalem",
             "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H", *VTIMEZONE.splitlines()]

    for lesson in lessons:
        name = names.get(lesson.student_id, "")
        title = f"שיעור פסנתר: {name}" if several else "שיעור פסנתר"
        cancelled = lesson.status.startswith("cancelled")
        if cancelled:
            title = f"בוטל: {title}"
        end = lesson.starts_at + timedelta(minutes=lesson.duration_minutes)
        lines += ["BEGIN:VEVENT", f"UID:lesson-{lesson.id}@pipo", f"DTSTAMP:{stamp}",
                  f"DTSTART:{_utc(lesson.starts_at)}", f"DTEND:{_utc(end)}", f"SUMMARY:{escape(title)}",
                  f"STATUS:{'CANCELLED' if cancelled else 'CONFIRMED'}"]
        if location:
            lines.append(f"LOCATION:{escape(location)}")
        if lesson.learned and user.role != "teacher":
            lines.append(f"DESCRIPTION:{escape('בשיעור: ' + lesson.learned)}")
        if feed.lesson_alarm_minutes and not cancelled and lesson.status == "scheduled":
            lines += _alarm(feed.lesson_alarm_minutes, title)
        lines.append("END:VEVENT")

    days = [DAYS[int(d)] for d in feed.practice_days.split(",") if d.strip().isdigit() and int(d) < 7]
    if user.role != "teacher" and days and feed.practice_time:
        hour, minute = (int(x) for x in feed.practice_time.split(":"))
        # The first occurrence must itself be one of the chosen days: calendars always show DTSTART.
        day = now.astimezone(ISRAEL).date()
        chosen = {DAYS.index(d) for d in days}
        while (day.weekday() + 1) % 7 not in chosen:  # Python: Monday=0; here Sunday=0
            day += timedelta(days=1)
        start = datetime(day.year, day.month, day.day, hour, minute)
        who = [names[i] for i in sorted(allowed or [])] if user.role == "parent" else []
        title = "זמן לתרגל פסנתר" + (f": {', '.join(who)}" if who else "")
        lines += ["BEGIN:VEVENT", f"UID:practice-{user.id}@pipo", f"DTSTAMP:{stamp}",
                  f"DTSTART;TZID=Asia/Jerusalem:{start:%Y%m%dT%H%M%S}",
                  f"DTEND;TZID=Asia/Jerusalem:{start + timedelta(minutes=15):%Y%m%dT%H%M%S}",
                  f"RRULE:FREQ=WEEKLY;BYDAY={','.join(days)}", f"SUMMARY:{escape(title)}",
                  f"DESCRIPTION:{escape('חמש דקות עם פיפו: הקלטה קצרה ושיעורי הבית.')}",
                  "TRANSP:TRANSPARENT", *_alarm(0, title), "END:VEVENT"]

    lines.append("END:VCALENDAR")
    return "\r\n".join(fold(line) for line in lines) + "\r\n"
