from .conftest import enrolled_student, register


def family(client, teacher):
    noa = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    student, _ = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    parent, _ = register(client, "parent", "p@example.com", "רונית", family_code=noa["family_code"])
    return noa["id"], student, parent


def unread(client, headers):
    return client.get("/api/messages/unread", headers=headers).json()["count"]


def test_teacher_and_family_share_one_conversation(client, teacher):
    sid, student, parent = family(client, teacher)
    res = client.post(f"/api/messages/students/{sid}", headers=teacher, json={"body": "  מחר השיעור ב-17:00  "})
    assert res.status_code == 201 and res.json()["body"] == "מחר השיעור ב-17:00" and res.json()["mine"]
    client.post(f"/api/messages/students/{sid}", headers=parent, json={"body": "תודה, נגיע"})

    thread = client.get(f"/api/messages/students/{sid}", headers=student).json()
    assert [m["body"] for m in thread] == ["מחר השיעור ב-17:00", "תודה, נגיע"]
    assert [m["sender_role"] for m in thread] == ["teacher", "parent"] and not any(m["mine"] for m in thread)


def test_unread_counts_and_reading(client, teacher):
    sid, student, parent = family(client, teacher)
    client.post(f"/api/messages/students/{sid}", headers=parent, json={"body": "אפשר להחליף שעה?"})
    assert unread(client, teacher) == 1 and unread(client, student) == 1 and unread(client, parent) == 0
    threads = client.get("/api/messages/threads", headers=teacher).json()
    assert threads[0]["student_id"] == sid and threads[0]["unread"] == 1 and threads[0]["last_sender_name"] == "רונית"

    client.get(f"/api/messages/students/{sid}", headers=teacher)  # opening marks it read
    assert unread(client, teacher) == 0 and unread(client, student) == 1


def test_teacher_sees_every_student_family_sees_only_theirs(client, teacher):
    sid, _, parent = family(client, teacher)
    other, _ = enrolled_student(client, teacher, "dan@example.com", "דן")
    assert len(client.get("/api/messages/threads", headers=teacher).json()) == 2
    assert [t["student_id"] for t in client.get("/api/messages/threads", headers=parent).json()] == [sid]
    assert client.get(f"/api/messages/students/{sid}", headers=other).status_code == 404
    assert client.post(f"/api/messages/students/{sid}", headers=other, json={"body": "x"}).status_code == 404
    assert client.post(f"/api/messages/students/{sid}", headers=parent, json={"body": "   "}).status_code == 422


def test_teacher_address_with_map_links(client, teacher):
    _, student, _ = family(client, teacher)
    assert client.get("/api/studio/location", headers=student).json()["address"] is None
    res = client.put("/api/studio/location", headers=teacher,
                     json={"address": "הרצל 10, תל אביב", "address_note": "קומה 2"}).json()
    assert res["waze_url"].startswith("https://waze.com/ul?q=") and "navigate=yes" in res["waze_url"]
    assert res["maps_url"].startswith("https://www.google.com/maps/search/?api=1&query=")
    seen = client.get("/api/studio/location", headers=student).json()
    assert seen["address"] == "הרצל 10, תל אביב" and seen["address_note"] == "קומה 2"
    assert client.put("/api/studio/location", headers=student, json={"address": "x"}).status_code == 403


def test_location_names_the_teacher_for_every_role(client, teacher):
    _, student, parent = family(client, teacher)
    for headers in (teacher, student, parent):
        assert client.get("/api/studio/location", headers=headers).json()["teacher_name"] == "המורה"
