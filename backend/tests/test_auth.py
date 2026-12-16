from .conftest import register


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
    student_headers, _ = register(client, "student", "s@example.com", "נועה")
    assert client.post("/api/students", json={"name": "x"}, headers=student_headers).status_code == 403
    assert client.post("/api/students", json={"name": "x"}, headers=teacher).status_code == 201


def test_new_student_joins_the_teachers_bank(client, teacher):
    _, user = register(client, "student", "s@example.com", "נועה")
    assert user["students"][0]["name"] == "נועה"
    names = [s["name"] for s in client.get("/api/students", headers=teacher).json()]
    assert "נועה" in names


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
    student, _ = register(client, "student", "s@example.com", "נועה")
    res = client.post("/api/sessions", data={"student_id": str(other["id"])},
                      files={"audio": ("a.wav", b"x", "audio/wav")}, headers=student)
    assert res.status_code == 404
