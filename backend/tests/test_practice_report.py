from app.analysis.synth import BPM, PIECE, synthesize, write_midi

from .conftest import enrolled_student, register


def _take(client, teacher, tmp_path, email, **synth):
    student, me = enrolled_student(client, teacher, email, "אדם לוי")
    sid = me["students"][0]["id"]
    a = client.post("/api/students/assignments", json={"student_id": sid, "piece_title": "יונתן הקטן"}, headers=teacher).json()
    client.post(f"/api/assignments/{a['id']}/reference", headers=teacher,
                files={"midi": ("p.mid", write_midi(tmp_path / "p.mid").read_bytes(), "audio/midi")})
    wav = synthesize(tmp_path / f"{email}.wav", notes=PIECE, **synth).read_bytes()
    res = client.post("/api/sessions", data={"student_id": str(sid), "assignment_id": str(a["id"])},
                      files={"audio": ("take.wav", wav, "audio/wav")}, headers=student)
    assert res.status_code == 201, res.json()
    return student, res.json()["id"], sid


def test_a_steady_take_reports_the_tempo_and_praise(client, teacher, tmp_path):
    student, take, _ = _take(client, teacher, tmp_path, "adam@example.com")
    r = client.get(f"/api/sessions/{take}/report", headers=student).json()
    assert r["piece_title"] == "יונתן הקטן" and r["student_headline"] == "כל הכבוד, אדם!"
    assert r["target_bpm"] == round(BPM)
    assert abs(r["avg_bpm"] - BPM) <= BPM * 0.1
    assert len(r["bar_bpm"]) == r["bar_count"] and r["bars_played"] == r["bar_count"]
    assert r["slow_bars"] == []
    assert "ברצף" in r["student_line"] and "בלי עצירות" in r["parent_succeeded"]


def test_a_slow_bar_shows_in_all_three_reports(client, teacher, tmp_path):
    student, take, _ = _take(client, teacher, tmp_path, "adam2@example.com", bar_stretch={3: 2.2})
    r = client.get(f"/api/sessions/{take}/report", headers=student).json()
    assert 3 in r["slow_bars"]
    assert r["bar_bpm"][2] < r["bar_bpm"][0] * 0.8
    assert "תיבה 3" in r["next_time"]
    assert "תיבה 3" in r["parent_help"]
    assert "בתיבה 3 הקצב ירד" in r["teacher_next_lesson"]


def test_only_the_family_and_teacher_read_the_report(client, teacher, tmp_path):
    _, take, _ = _take(client, teacher, tmp_path, "adam3@example.com")
    other = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()
    stranger, _ = register(client, "parent", "x@example.com", "הורה אחר", family_code=other["family_code"])
    assert client.get(f"/api/sessions/{take}/report", headers=stranger).status_code == 404
    assert client.get(f"/api/sessions/{take}/report", headers=teacher).status_code == 200
