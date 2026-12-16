from .conftest import enrolled_student, register

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\0" * 64


def _piece(client, teacher, student_id, **extra):
    return client.post("/api/students/assignments", headers=teacher,
                       json={"student_id": student_id, "piece_title": "מינואט", **extra}).json()


def test_teacher_sets_book_and_pages_and_can_clear_them(client, teacher):
    s = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    a = _piece(client, teacher, s["id"], book="פסנתר לילדים 2", pages="12")
    assert (a["book"], a["pages"]) == ("פסנתר לילדים 2", "12")
    a = client.patch(f"/api/assignments/{a['id']}", json={"pages": " 12–13 ", "book": ""}, headers=teacher).json()
    assert (a["book"], a["pages"], a["piece_title"]) == (None, "12–13", "מינואט")
    assert client.patch(f"/api/assignments/{a['id']}", json={"piece_title": " "}, headers=teacher).status_code == 400


def test_page_photo_only_for_the_student_family_and_teacher(client, teacher):
    student_headers, me = enrolled_student(client, teacher, "noa@example.com", "נועה")
    a = _piece(client, teacher, me["students"][0]["id"])
    up = client.post(f"/api/assignments/{a['id']}/score-image", files={"image": ("p.png", PNG, "image/png")}, headers=teacher)
    assert up.status_code == 200 and up.json()["score_image_path"].endswith(".png")

    assert client.get(f"/api/assignments/{a['id']}/score-image", headers=student_headers).content == PNG
    assert client.get(f"/api/assignments/{a['id']}/score-image", headers=teacher).status_code == 200

    other = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()
    stranger, _ = register(client, "parent", "dan-mom@example.com", "אמא של דן", family_code=other["family_code"])
    assert client.get(f"/api/assignments/{a['id']}/score-image", headers=stranger).status_code == 404
    # families can't change it
    assert client.post(f"/api/assignments/{a['id']}/score-image", files={"image": ("p.jpg", JPG, "image/jpeg")},
                       headers=student_headers).status_code == 403
    assert client.patch(f"/api/assignments/{a['id']}", json={"pages": "1"}, headers=student_headers).status_code == 403


def test_a_new_photo_replaces_the_old_one_and_non_images_are_refused(client, teacher, tmp_path):
    s = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    a = _piece(client, teacher, s["id"])
    first = client.post(f"/api/assignments/{a['id']}/score-image", files={"image": ("p.png", PNG, "image/png")}, headers=teacher).json()
    second = client.post(f"/api/assignments/{a['id']}/score-image", files={"image": ("p.jpg", JPG, "image/jpeg")}, headers=teacher).json()
    assert second["score_image_path"].endswith(".jpg")
    assert not (tmp_path / first["score_image_path"].split("/")[-1]).exists()

    fake = client.post(f"/api/assignments/{a['id']}/score-image", headers=teacher,
                       files={"image": ("page.png", b"<html>not an image</html>", "image/png")})
    assert fake.status_code == 400

    cleared = client.delete(f"/api/assignments/{a['id']}/score-image", headers=teacher).json()
    assert cleared["score_image_path"] is None
    assert client.get(f"/api/assignments/{a['id']}/score-image", headers=teacher).status_code == 404
