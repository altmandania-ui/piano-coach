"""Building the weekly timetable from everyone's availability.

Times are minutes from midnight; weekdays are 0=Sunday … 6=Saturday (the Israeli week).

The solver is a small constraint search:
- every student needs one weekly lesson of their length, inside both their own availability and
  the teacher's working hours, without overlapping another lesson (plus an optional break);
- the most constrained students are placed first (fewest possible start times);
- among valid starts it prefers keeping a student's current slot, then times next to lessons
  already placed (a compact day for the teacher), then earlier times;
- if not everyone fits, it keeps the arrangement that places the most students and reports who
  couldn't be placed and why.
It's deterministic: the same input always gives the same timetable.
"""

from dataclasses import dataclass, field

STEP = 15  # candidate start times every 15 minutes
DAY_NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"]


@dataclass(frozen=True)
class Window:
    weekday: int
    start: int  # minutes from midnight
    end: int


@dataclass
class StudentRequest:
    student_id: int
    name: str
    duration: int
    availability: list[Window]
    current: tuple[int, int] | None = None  # (weekday, start) of the existing slot, if any
    locked: bool = False  # the teacher fixed this slot by hand: keep it as is


@dataclass(frozen=True)
class Placement:
    student_id: int
    weekday: int
    start: int
    end: int


@dataclass
class Unplaced:
    student_id: int
    name: str
    reason: str


@dataclass
class Solution:
    placements: list[Placement] = field(default_factory=list)
    unplaced: list[Unplaced] = field(default_factory=list)


def fmt_time(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _intersect(a: list[Window], b: list[Window]) -> list[Window]:
    out = []
    for x in a:
        for y in b:
            if x.weekday == y.weekday:
                s, e = max(x.start, y.start), min(x.end, y.end)
                if e > s:
                    out.append(Window(x.weekday, s, e))
    return out


def candidate_starts(req: StudentRequest, teacher_hours: list[Window]) -> list[tuple[int, int]]:
    starts = set()
    for w in _intersect(req.availability, teacher_hours):
        first = -(-w.start // STEP) * STEP  # round up to the grid
        for s in range(first, w.end - req.duration + 1, STEP):
            starts.add((w.weekday, s))
    return sorted(starts)


def solve(requests: list[StudentRequest], teacher_hours: list[Window], buffer: int = 0,
          max_nodes: int = 200_000) -> Solution:
    solution = Solution()
    busy: dict[int, list[tuple[int, int]]] = {d: [] for d in range(7)}  # weekday -> [(start, end)]

    def fits(day: int, start: int, end: int) -> bool:
        return all(end + buffer <= s or start >= e + buffer for s, e in busy[day])

    # Locked slots are fixed first.
    free_requests = []
    for req in requests:
        if req.locked and req.current:
            day, start = req.current
            busy[day].append((start, start + req.duration))
            solution.placements.append(Placement(req.student_id, day, start, start + req.duration))
        else:
            free_requests.append(req)

    options: dict[int, list[tuple[int, int]]] = {}
    for req in free_requests:
        options[req.student_id] = candidate_starts(req, teacher_hours)
        if not options[req.student_id]:
            reason = ("לא הוזנה זמינות" if not req.availability
                      else "אין חפיפה בין הזמינות לשעות העבודה של המורה (או שהחלון קצר מאורך השיעור)")
            solution.unplaced.append(Unplaced(req.student_id, req.name, reason))

    order = sorted((r for r in free_requests if options[r.student_id]),
                   key=lambda r: (len(options[r.student_id]), r.student_id))

    best: list[Placement] = []
    current: list[Placement] = []
    nodes = 0

    def preference(req: StudentRequest, day: int, start: int) -> tuple:
        end = start + req.duration
        keeps_current = req.current == (day, start)
        adjacent = any(abs(start - (e + buffer)) == 0 or abs(end + buffer - s) == 0 for s, e in busy[day])
        return (not keeps_current, not adjacent, day, start)

    def search(i: int) -> bool:
        nonlocal best, nodes
        nodes += 1
        if len(current) > len(best):
            best = list(current)
        if i == len(order):
            return len(current) == len(order)  # stop only when everyone is placed
        if nodes > max_nodes or len(current) + (len(order) - i) <= len(best):
            return False  # out of budget, or can't beat the best found so far
        req = order[i]
        for day, start in sorted(options[req.student_id], key=lambda o: preference(req, *o)):
            end = start + req.duration
            if fits(day, start, end):
                busy[day].append((start, end))
                current.append(Placement(req.student_id, day, start, end))
                if search(i + 1):
                    return True
                current.pop()
                busy[day].remove((start, end))
        # Leave this student out and try to place the rest.
        return search(i + 1)

    search(0)
    solution.placements.extend(best)
    placed = {p.student_id for p in best}
    for req in order:
        if req.student_id not in placed:
            solution.unplaced.append(Unplaced(req.student_id, req.name,
                                              "כל השעות שמתאימות לו/ה כבר תפוסות על ידי תלמידים אחרים"))
    solution.placements.sort(key=lambda p: (p.weekday, p.start))
    return solution
