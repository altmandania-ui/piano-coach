# Class demo

A full demo studio: one teacher, 9 students at different levels, parents, a term of lessons, homework,
yearly programmes, a weekly timetable with the rest of the school year generated, and 15 practice
recordings that were really analysed by the app.

## Set it up (once, before class)

```bash
cd backend
uv run python -m app.seed --reset     # wipes the local database and loads the demo (about 5 seconds)
uv run uvicorn app.main:app --reload

cd ../frontend
npm run dev                           # open the address it prints
```

Run `--reset` again any time to get a clean demo back. **It deletes everything in the local database.**
All data is saved in `backend/piano_coach.db`, so the demo stays there between runs.

## Accounts

Every account's password is **piano1234**.

| Who | Email | Sees |
|---|---|---|
| Teacher (מיכל) | teacher@example.com | all 9 students, the timetable |
| Student | noa@example.com | נועה: 4 recordings, clear improvement |
| Student | dan@example.com | דן: beginner, early mistakes |
| Student | maya@example.com | מאיה |
| Student | itay@example.com | איתי: preparing a recital |
| Student | tamar@example.com | תמר: preparing for the music bagrut |
| Student | yoav@example.com | יואב |
| Parent (רונית) | parent@example.com | נועה |
| Parent (יעל) | yael@example.com | **two children**: דן and מאיה |
| Parent (סיגל) | sigal@example.com | תמר |
| Parent (מירב) | merav@example.com | יואב |

עומר, ליה and שירה have no accounts yet: their family codes are still waiting to be used.

## A walkthrough (about 10 minutes)

1. **Teacher → תלמידים.** The student bank, each student with level and family code.
2. **Onboard a new student live.** Press "תלמיד/ה חדש/ה", fill in name, level, age and parent details, and
   save. The family code appears with a WhatsApp invite for the parent.
3. **Open נועה כהן.** Her details, then the tabs: lessons (with a late cancellation), homework steps with
   progress dots, the yearly programme, and **הקלטות**: four recordings that go from 81% with
   trouble circled in bars 3–4 to 100%.
4. **Teacher → לו"ז.** The weekly timetable. שירה אברהם was just onboarded and has no slot yet. Press
   "בנייה אוטומטית מהזמינות" and she is placed inside her family's available hours without clashing.
5. **Teacher → תשלומים.** Every family's balance: דן and מאיה are one family with one balance (₪370 open),
   איתי paid ahead, תמר is paid up. Open a family to see the statement and record a payment (Bit, cash...).
6. **Log in as sigal@example.com** (תמר's mother) on a Wednesday: תמר has a lesson today, so pressing
   "ביטול" warns that cancelling on the day itself is charged. Cancelling a later lesson is free.
7. **Teacher → הודעות.** The red badge: רונית (נועה's mother) asked about Hanukkah and איתי sent a recording
   note. Open נועה's conversation and reply live; the family sees it within seconds. The teacher's address is
   under החשבון.
8. **Log in as yael@example.com.** One parent and two children: switch between דן and מאיה and see
   upcoming lessons (the Hanukkah break is skipped), what was learned, and homework. Under לו״ז, the studio
   address with Waze and Google Maps buttons.
9. **Reminders and calendar, as רונית (parent@example.com).** On לו״ז press "הוספה ליומן בטלפון ותזכורות"
   (or go to החשבון → תזכורות ויומן):
   - Pick **תזכורת לפני שיעור** (an hour before is the default).
   - Under **תזכורת לתרגל**, tap practice days on the little piano keys (say א, ג, ה) and set a time.
   - Press **הוספה ליומן בטלפון**. The Mac's Calendar app opens and asks to subscribe: accept, and נועה's
     lessons appear in the real calendar with the alert, the studio address, and the weekly practice reminder.
   - Show that it stays in sync: cancel one of נועה's upcoming lessons in the app, then in Calendar choose
     View → Refresh Calendars (⌘R). The lesson shows as cancelled.
   - Log in as the teacher and subscribe the same way: her calendar has every lesson, each with the
     student's name. Families only ever get their own.
10. **Log in as noa@example.com.** The student's side: practise, record, and see her progress. Under
   החשבון she can set her own practice reminder.

The holiday dates in the demo are examples, not an official school calendar.

**About the calendar in class:** while the app runs on the laptop, only the laptop's own Calendar app can
subscribe. The Google Calendar button and phones need the app to be online, and the screen says so. After
class, remove the demo calendar from the Mac: in Calendar, right-click "פיפו: שיעורי פסנתר" → Unsubscribe.
