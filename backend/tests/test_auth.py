from .conftest import enrolled_student, register


def test_first_account_can_be_teacher_only_once(client):
    assert client.get("/api/auth/status").json() == {"teacher_exists": False}
    register(client, "teacher", "t@example.com")
    assert client.get("/api/auth/status").json() == {"teacher_exists": True}
    res = client.post("/api/auth/register", json={
        "name": "x", "email": "t2@example.com", "password": "secret-pass-1", "role": "teacher"})
    assert res.status_code == 400


def test_login_and_logout(client):
    register(client, "teacher", "t@example.com")
    assert client.post("/api/auth/login", json={"email": "t@example.com", "password": "wrong-pass"}).status_code == 401
    token = client.post("/api/auth/login", json={"email": "T@example.com", "password": "secret-pass-1"}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/auth/me", headers=headers).json()["role"] == "teacher"
    client.post("/api/auth/logout", headers=headers)
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_endpoints_require_login(client):
    assert client.get("/api/students").status_code == 401
    assert client.get("/api/sessions").status_code == 401


def test_only_teacher_adds_students(client, teacher):
    student_headers, _ = enrolled_student(client, teacher, "s@example.com", "נועה")
    assert client.post("/api/students", json={"name": "x"}, headers=student_headers).status_code == 403
    assert client.post("/api/students", json={"name": "x"}, headers=teacher).status_code == 201


def test_student_cannot_sign_up_without_a_code(client, teacher):
    res = client.post("/api/auth/register", json={
        "name": "נועה", "email": "s@example.com", "password": "secret-pass-1", "role": "student"})
    assert res.status_code == 400
    assert client.get("/api/students", headers=teacher).json() == []


def test_teacher_onboards_a_student(client, teacher):
    res = client.post("/api/students", headers=teacher, json={
        "name": "  נועה כהן ", "level": "מתחיל", "age": 9, "parent_name": "רונית",
        "parent_phone": "050-1234567", "notes": "רוצה לנגן שירים מסרטים", })
    assert res.status_code == 201, res.json()
    noa = res.json()
    assert noa["name"] == "נועה כהן" and noa["age"] == 9 and noa["parent_phone"] == "050-1234567"
    assert len(noa["family_code"]) == 6

    # The student signs up with the code and lands on the record the teacher made.
    _, user = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    assert user["students"][0]["id"] == noa["id"] and user["students"][0]["level"] == "מתחיל"


def test_onboarding_validates_input(client, teacher):
    assert client.post("/api/students", headers=teacher, json={"name": "   "}).status_code == 422
    assert client.post("/api/students", headers=teacher, json={"name": "x", "age": 200}).status_code == 422


def test_teacher_edits_student_details(client, teacher):
    noa = client.post("/api/students", headers=teacher, json={"name": "נועה", "level": "מתחיל"}).json()
    res = client.patch(f"/api/students/{noa['id']}", headers=teacher, json={"level": "שנה שנייה", "notes": " "})
    assert res.status_code == 200
    assert res.json()["level"] == "שנה שנייה" and res.json()["notes"] is None and res.json()["name"] == "נועה"

    student, _ = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    assert client.patch(f"/api/students/{noa['id']}", headers=student, json={"level": "x"}).status_code == 403


def test_parent_sees_only_their_own_child(client, teacher):
    noa = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    dan = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()

    parent, user = register(client, "parent", "p@example.com", "אמא של נועה", family_code=noa["family_code"].lower())
    assert [s["id"] for s in user["students"]] == [noa["id"]]
    assert [s["id"] for s in client.get("/api/students", headers=parent).json()] == [noa["id"]]
    assert client.get(f"/api/students/{noa['id']}/report", headers=parent).status_code == 200
    assert client.get(f"/api/students/{dan['id']}/report", headers=parent).status_code == 404
    assert client.get(f"/api/students/{dan['id']}/assignments", headers=parent).status_code == 404
    assert client.get(f"/api/sessions?student_id={dan['id']}", headers=parent).status_code == 404

    # Linking a second child with its code works.
    me = client.post("/api/auth/link-child", json={"family_code": dan["family_code"]}, headers=parent).json()
    assert {s["id"] for s in me["students"]} == {noa["id"], dan["id"]}


def test_parent_needs_a_valid_code(client, teacher):
    res = client.post("/api/auth/register", json={
        "name": "x", "email": "p@example.com", "password": "secret-pass-1", "role": "parent", "family_code": "NOPE00"})
    assert res.status_code == 400


def test_student_with_code_links_once(client, teacher):
    noa = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    _, user = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    assert user["students"][0]["id"] == noa["id"]
    res = client.post("/api/auth/register", json={"name": "x", "email": "s2@example.com", "password": "secret-pass-1",
                                                  "role": "student", "family_code": noa["family_code"]})
    assert res.status_code == 400


def test_student_cannot_upload_for_another_student(client, teacher):
    other = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()
    student, _ = enrolled_student(client, teacher, "s@example.com", "נועה")
    res = client.post("/api/sessions", data={"student_id": str(other["id"])},
                      files={"audio": ("a.wav", b"x", "audio/wav")}, headers=student)
    assert res.status_code == 404
