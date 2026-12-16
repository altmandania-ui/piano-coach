from app.services.drills import bar_label, focus_bars


def test_picks_the_longest_run_with_a_bar_of_lead_in():
    assert focus_bars([3, 9, 10, 11, 20]) == (8, 11)


def test_earliest_run_wins_a_tie_and_never_goes_below_bar_one():
    assert focus_bars([1, 2, 7, 8]) == (1, 2)


def test_bar_label_reads_naturally():
    assert bar_label(4, 4) == "תיבה 4"
    assert bar_label(4, 6) == "תיבות 4–6"
