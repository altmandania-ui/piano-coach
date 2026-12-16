from app.scheduling import StudentRequest, Window, candidate_starts, solve

TEACHER = [Window(d, 14 * 60, 20 * 60) for d in range(0, 5)]  # Sun–Thu 14:00–20:00


def req(i, windows, duration=45, **kw):
    return StudentRequest(student_id=i, name=f"s{i}", duration=duration, availability=windows, **kw)


def no_overlaps(placements, buffer=0):
    by_day = {}
    for p in placements:
        by_day.setdefault(p.weekday, []).append(p)
    for items in by_day.values():
        items.sort(key=lambda p: p.start)
        for a, b in zip(items, items[1:]):
            assert a.end + buffer <= b.start, (a, b)


def test_candidates_respect_both_windows_and_grid():
    r = req(1, [Window(1, 15 * 60 + 10, 16 * 60 + 30)])
    assert candidate_starts(r, TEACHER) == [(1, 15 * 60 + 15), (1, 15 * 60 + 30), (1, 15 * 60 + 45)]


def test_most_constrained_student_gets_the_only_slot():
    # Student 1 can only do Monday 16:00–16:45; student 2 is flexible on Monday.
    students = [req(2, [Window(1, 15 * 60, 18 * 60)]), req(1, [Window(1, 16 * 60, 16 * 60 + 45)])]
    sol = solve(students, TEACHER)
    assert not sol.unplaced
    assert any(p.student_id == 1 and p.start == 16 * 60 for p in sol.placements)
    no_overlaps(sol.placements)


def test_buffer_between_lessons():
    students = [req(i, [Window(2, 14 * 60, 16 * 60)]) for i in range(1, 3)]
    sol = solve(students, TEACHER, buffer=15)
    assert not sol.unplaced
    no_overlaps(sol.placements, buffer=15)


def test_reports_who_does_not_fit_and_why():
    one_slot = [Window(3, 17 * 60, 17 * 60 + 45)]
    students = [req(1, one_slot), req(2, one_slot), req(3, []), req(4, [Window(6, 10 * 60, 12 * 60)])]
    sol = solve(students, TEACHER)
    assert len(sol.placements) == 1
    reasons = {u.student_id: u.reason for u in sol.unplaced}
    assert "תפוסות" in reasons[2] or "תפוסות" in reasons[1]
    assert "לא הוזנה" in reasons[3]
    assert "חפיפה" in reasons[4]  # Saturday: the teacher doesn't work


def test_finds_a_full_arrangement_when_greedy_would_fail():
    # If student 1 took Sunday 14:00 first, student 2 would have nothing. The search must back up.
    students = [
        req(1, [Window(0, 14 * 60, 15 * 60), Window(1, 14 * 60, 14 * 60 + 45)]),
        req(2, [Window(0, 14 * 60, 14 * 60 + 45)]),
        req(3, [Window(1, 14 * 60, 16 * 60)]),
    ]
    sol = solve(students, TEACHER)
    assert not sol.unplaced
    no_overlaps(sol.placements)


def test_keeps_current_slot_and_locked_slots():
    students = [
        req(1, [Window(1, 14 * 60, 18 * 60)], current=(1, 17 * 60)),
        req(2, [Window(1, 14 * 60, 18 * 60)], current=(1, 14 * 60), locked=True),
    ]
    sol = solve(students, TEACHER)
    by_id = {p.student_id: p for p in sol.placements}
    assert by_id[1].start == 17 * 60
    assert by_id[2].start == 14 * 60


def test_twenty_students_full_week():
    students = [req(i, [Window(i % 5, 14 * 60, 20 * 60)]) for i in range(1, 21)]
    sol = solve(students, TEACHER)
    assert not sol.unplaced
    no_overlaps(sol.placements)


def test_does_not_settle_for_skipping_when_everyone_can_fit():
    # Student 1 (fewest options) prefers Sunday 14:00, which blocks student 2's only slot.
    # Placing 1 there and skipping 2 must not end the search: 1 can move to Monday.
    students = [
        req(1, [Window(0, 14 * 60, 14 * 60 + 45), Window(1, 14 * 60, 14 * 60 + 45)]),
        req(2, [Window(0, 14 * 60, 15 * 60)]),  # Sun 14:00 or 14:15: both clash with 1 on Sunday
    ]
    sol = solve(students, TEACHER)
    assert not sol.unplaced, sol.unplaced
