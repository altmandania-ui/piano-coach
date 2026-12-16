# Figma "Pipo" ↔ code

Figma file key `ONIkys3aSggOzkI7j5I7OZ`, page `0:1`. Page 2 (`14:402`) is not used: the student plays from the printed score, the app only records. Last synced: 2026-12-16.
To check for design changes, compare the page's frames and components with the lists below; fetch only what changed.

## Components (src/ui/pipo)

| Figma | Code |
|---|---|
| Pipo / Avatar (26:1063, 20 states) | `Avatar.tsx` (images in `src/assets/pipo-ui/avatar-NN-*.png`) |
| Pipo / Button (18:64: Primary, Secondary, Quiet) | `Controls.tsx` `PipoButton` (+ `text` variant for link-like lines) |
| Pipo / Back (18:65), Pipo / Header (18:202) | `Controls.tsx` `BackButton`, `ScreenHeader` |
| Pipo / Recorder (18:148: Start, Stop, Waiting) | `Controls.tsx` `Recorder` |
| Pipo / Choice (22:534) | `Controls.tsx` `Choice` |
| Pipo / Teacher message (18:68) | `Cards.tsx` `TeacherMessage` (tones lilac / butter / mint) |
| Pipo / Instruction (18:126) | `Cards.tsx` `Instruction` |
| Pipo / Privacy (18:207) | `Cards.tsx` `InfoCard` |
| Pipo / Feedback (18:131), Pipo / Family tip (22:535) | `Cards.tsx` `Feedback` |
| Pipo / Metric (18:123) | `Cards.tsx` `Metric`, `MetricPair` |
| Pipo / Recipient (18:134), Delivery (22:522), Practice log (22:526), Summary (22:538) | `Cards.tsx` `RowCard` |
| Pipo / Assignment field (22:511) | `Cards.tsx` `FieldCard` |
| Pipo / Student (22:514) | `Cards.tsx` `StudentRow` |
| Pipo / Homework (22:432) | `Cards.tsx` `HomeworkCard` |
| Pipo / Weekly goal (22:487) | `Charts.tsx` `WeeklyGoal` |
| Pipo / Tempo history (22:439) | `Charts.tsx` `TempoHistory` |
| "Tempo per measure" frame (19:478) | `Charts.tsx` `TempoPerBar` |
| Pipo / Session (18:149), Audio level (18:73) | `Session.tsx` |

Styles: `src/styles/pipo-ui.css` (loaded last; also retunes the shared colour tokens).

## Screens

| Figma frame | Route | Code |
|---|---|---|
| home / Pipo Record 0 (19:107) | `/practice` | `features/practice/StudentPractice.tsx` |
| Pipo Record 1 · לפני ההקלטה (19:148) | `/practice/record?assignment=&homework=` | `features/practice/RecordFlow.tsx` (step before) |
| Pipo Record 2 · הקלטה (19:160), 3 · הפסקה (19:172) | same | RecordFlow (recording / paused) |
| Pipo Record 4 · ניתוח (19:184) | same | RecordFlow (analyzing) |
| Pipo Record 5 · סיכום לתלמיד (19:196) | same | RecordFlow (summary) |
| Pipo Record 6 · דוח להורה (19:208), Parent 4 · דוח (24:731, 24:1104) | `/report/:sessionId?view=family` | `features/reports/SessionReport.tsx` |
| Pipo Record 7 · דוח למורה (19:220), Teacher 6 · דוח (23:515) | `/report/:sessionId?view=teacher` | SessionReport |
| Teacher 1 · היום שלי (23:343) | `/today` | `features/today/TeacherToday.tsx` |
| Teacher 2 · התקדמות (23:355) | `/students/:id/progress` | `features/students/StudentProgress.tsx` |
| Teacher 3 · משימה חדשה (23:367, 24:817) | `/students/:id/tasks/new` | `features/homework/NewTask.tsx` (form) |
| Teacher 4 · תצוגה מקדימה (23:379, 24:855) | same | NewTask (preview) |
| Teacher 5 · המשימה נשלחה (23:391, 24:893) | same | NewTask (sent) |
| Parent 1 · התרגול של אדם (24:545, 24:920) | `/children/:id` | `features/students/Children.tsx` |
| Parent 2 · משימה מילנה (24:557, 24:972) | `/children/:id/tasks/:taskId` | `features/homework/TaskView.tsx` (family) |
| Parent 3 · מעקב שבועי (24:569, 24:1008) | `/children/:id/week` | StudentProgress (parent) |
| Student · משימה מילנה (24:777, 24:1141) | `/practice/tasks/:taskId` | TaskView (student) |


Not in Figma (asked for in chat, styled to match): the faces for how practising felt (`ui/pipo/Mood.tsx`): a picker
after practising (RecordFlow summary), the faces in the week strip, and a month calendar on the parent
home and the week page. API: `GET/PUT /api/students/:id/moods`.

Screens with no Figma frame (schedule, payments, messages, account, programme, lessons, the full student card at
`/students/:id` and `/children/:id/details`) keep their layout and take the Pipo colours from the tokens.

## Deliberate differences

- "Pipo / Privacy" says the recording itself is not sent. In this app the teacher can listen to recordings, so the
  card says that instead.
- The bar choices on the new-task form come from the latest recording (whole piece, and the bars around the
  weakest one), with editable "from / to" fields under them.
