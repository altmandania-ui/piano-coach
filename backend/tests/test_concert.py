import json

from app.analysis.synth import PIECE, synthesize, write_midi
from app.services.concert import readiness

from .conftest import enrolled_student


def analysis(accuracy=100.0, tempo=100.0, mistakes=(), problem_bars=()):
    return {"accuracy_percent": accuracy, "tempo_percent": tempo, "mistakes": list(mistakes),
            "problem_bars": list(problem_bars), "summary": "", "duration_seconds": 20}


def stop(bar):
    return {"kind": "hesitation", "bar": bar, "detail": ""}


def test_a_clean_steady_run_is_ready_for_the_stage():
    r = readiness(analysis())
    assert r["level"] == "ready" and r["score"] == 100
    assert all(c["ok"] for c in r["checks"])
    assert "קהל" in r["next_step"]


def test_stopping_costs_more_than_a_few_wrong_notes():
    with_stops = readiness(analysis(accuracy=97, mistakes=[stop(3), stop(6)]))
    with_slips = readiness(analysis(accuracy=88))
    assert with_stops["score"] < with_slips["score"]
    assert with_stops["level"] != "ready"
    assert "תיבות 3, 6" in with_stops["next_step"]  # the advice is to keep going, at those bars


def test_rushing_or_a_wandering_tempo_breaks_the_pulse_check():
    r = readiness(analysis(tempo=130))
    assert not next(c for c in r["checks"] if c["key"] == "pulse")["ok"]
    assert "מטרונום" in r["next_step"]


def test_a_take_that_stops_halfway_is_not_ready():
    r = readiness({"accuracy_percent": None, "partial": True, "summary": "", "duration_seconds": 4})
    assert r["level"] == "not_yet" and r["score"] == 0


def test_no_score_attached_says_what_to_do():
    r = readiness({"accuracy_percent": None, "summary": "", "duration_seconds": 30})
    assert r["level"] == "no_score"


def test_concert_upload_stores_readiness(client, teacher, tmp_path):
    student, me = enrolled_student(client, teacher, "kid@example.com")
    sid = me["students"][0]["id"]
    a = client.post("/api/students/assignments", json={"student_id": sid, "piece_title": "מזמור"}, headers=teacher).json()
    client.post(f"/api/assignments/{a['id']}/reference", headers=teacher,
                files={"midi": ("p.mid", write_midi(tmp_path / "p.mid").read_bytes(), "audio/midi")})
    wav = synthesize(tmp_path / "take.wav", notes=PIECE).read_bytes()

    res = client.post("/api/sessions", data={"student_id": str(sid), "assignment_id": str(a["id"]), "mode": "concert"},
                      files={"audio": ("take.wav", wav, "audio/wav")}, headers=student)
    assert res.status_code == 201, res.json()
    body = res.json()
    assert body["mode"] == "concert"
    assert json.loads(body["analysis_json"])["concert"]["level"] in ("ready", "almost")

    bad = client.post("/api/sessions", data={"student_id": str(sid), "mode": "party"},
                      files={"audio": ("take.wav", wav, "audio/wav")}, headers=student)
    assert bad.status_code == 422


def test_readiness_is_plain_json_even_from_numpy_numbers():
    import numpy as np
    r = readiness(analysis(accuracy=np.float64(95.0), tempo=np.float64(130.0), mistakes=[stop(2)]))
    json.dumps(r)  # raised "Object of type bool is not JSON serializable" before


def test_a_take_with_a_stop_is_scored_end_to_end(client, teacher, tmp_path):
    student, me = enrolled_student(client, teacher, "kid2@example.com")
    sid = me["students"][0]["id"]
    a = client.post("/api/students/assignments", json={"student_id": sid, "piece_title": "מזמור"}, headers=teacher).json()
    client.post(f"/api/assignments/{a['id']}/reference", headers=teacher,
                files={"midi": ("p.mid", write_midi(tmp_path / "p.mid").read_bytes(), "audio/midi")})
    wav = synthesize(tmp_path / "stop.wav", notes=PIECE, bar_stretch={3: 2.2}).read_bytes()
    body = client.post("/api/sessions", data={"student_id": str(sid), "assignment_id": str(a["id"]), "mode": "concert"},
                       files={"audio": ("t.wav", wav, "audio/wav")}, headers=student).json()
    assert body["status"] == "analyzed", body["summary"]
    concert = json.loads(body["analysis_json"])["concert"]
    assert not next(c for c in concert["checks"] if c["key"] == "flow")["ok"]
