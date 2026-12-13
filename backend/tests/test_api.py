from datetime import date
from io import BytesIO
from urllib.parse import unquote

from PIL import Image
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.modules.users.models import User, UserRole
from app.seed import run_seed


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_gyandeep.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    try:
        run_seed(db)
        # Ensure isolated test DB has predictable test Super Admin credentials
        # while keeping the user's seed.py credentials completely untouched.
        if not db.query(User).filter(User.email == "owner@gyandeep.in").first():
            db.add(
                User(
                    full_name="Test Super Admin",
                    email="owner@gyandeep.in",
                    phone="919800000009",
                    password_hash=hash_password("Admin@123"),
                    role=UserRole.SUPER_ADMIN.value,
                    is_active=True,
                )
            )
            db.commit()
    finally:
        db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _login(client: TestClient, identifier: str, password: str, portal_type: str = "any") -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password, "portal_type": portal_type},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _make_sample_png() -> BytesIO:
    buf = BytesIO()
    Image.new("RGB", (120, 120), color=(212, 175, 55)).save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_auth_login_refresh_and_logout(client: TestClient):
    login_data = _login(client, "owner@gyandeep.in", "Admin@123", "staff")
    assert login_data["user"]["role"] == "super_admin"
    access = login_data["access_token"]
    refresh = login_data["refresh_token"]

    me_resp = client.get("/api/v1/auth/me", headers=_auth_header(access))
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "owner@gyandeep.in"

    # Refresh token rotation
    ref_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert ref_resp.status_code == 200
    new_refresh = ref_resp.json()["refresh_token"]
    assert new_refresh != refresh

    # Old refresh token should now fail
    replay_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert replay_resp.status_code == 401

    # Logout revokes current refresh token
    out_resp = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": new_refresh},
        headers=_auth_header(ref_resp.json()["access_token"]),
    )
    assert out_resp.status_code == 200


def test_public_registration_approval_and_sibling_whatsapp(client: TestClient):
    photo_buf = _make_sample_png()
    reg_resp = client.post(
        "/api/v1/students/register",
        data={
            "student_name": "Neha Verma",
            "class_name": "7th",
            "school_name": "Kendriya Vidyalaya",
            "parent_name": "Mahesh Verma",
            "parent_whatsapp": "9876543219",
            "address": "24 Vidya Nagar",
            "password": "MyPassword123",
        },
        files={"photo": ("neha.png", photo_buf, "image/png")},
    )
    assert reg_resp.status_code == 201, reg_resp.text
    reg_no = reg_resp.json()["registration_no"]
    assert reg_resp.json()["approval_status"] == "approved"

    # Newly registered student can log in IMMEDIATELY without teacher approval
    neha_login = _login(client, reg_no, "MyPassword123", "student")
    assert neha_login["user"]["registration_no"] == reg_no

    # Sibling with SAME parent WhatsApp can still register cleanly and log in immediately
    sib_resp = client.post(
        "/api/v1/students/register",
        data={
            "student_name": "Sahil Verma",
            "class_name": "5th",
            "school_name": "Kendriya Vidyalaya",
            "parent_name": "Mahesh Verma",
            "parent_whatsapp": "9876543219",
            "address": "24 Vidya Nagar",
            "password": "MyPassword123",
        },
    )
    assert sib_resp.status_code == 201
    assert sib_resp.json()["approval_status"] == "approved"
    sib_login = _login(client, sib_resp.json()["registration_no"], "MyPassword123", "student")
    assert sib_login["user"]["class_name"] == "5th"

    # Teacher 1 (assigned 5th-7th) sees Neha's uploaded photo and can still manage student status
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")
    list_resp = client.get(
        "/api/v1/students?search=Neha",
        headers=_auth_header(teacher1["access_token"]),
    )
    assert list_resp.status_code == 200
    neha = list_resp.json()["items"][0]
    assert neha["photo_url"].startswith("/uploads/photos/")

    # Explicit rejection still blocks student login
    reject_resp = client.patch(
        f"/api/v1/students/{neha['id']}/approval",
        json={"approval_status": "rejected", "rejection_reason": "Duplicate test entry"},
        headers=_auth_header(teacher1["access_token"]),
    )
    assert reject_resp.status_code == 200
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"identifier": reg_no, "password": "MyPassword123", "portal_type": "student"},
        ).status_code
        == 403
    )


def test_teacher_single_class_assignment_and_strict_backend_rbac(client: TestClient):
    owner = _login(client, "owner@gyandeep.in", "Admin@123")
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th, 6th, 7th
    teacher2 = _login(client, "verma@gyandeep.in", "Teacher@123")   # 8th, 9th, 10th

    # Teacher cannot access Super Admin teachers route
    forb = client.get("/api/v1/teachers", headers=_auth_header(teacher1["access_token"]))
    assert forb.status_code == 403

    # Assigning already-taken class 10th to Teacher 1 without reassign_conflicts fails with 409
    conflict_resp = client.post(
        "/api/v1/teachers",
        json={
            "full_name": "Rakesh Jain",
            "email": "jain@gyandeep.in",
            "phone": "9811009988",
            "password": "Password@123",
            "title_prefix": "Sir",
            "assigned_classes": ["10th"],
            "reassign_conflicts": False,
        },
        headers=_auth_header(owner["access_token"]),
    )
    assert conflict_resp.status_code == 409

    # Teacher 1 lists students: must see ONLY 5th-7th, never 8th-10th
    t1_students = client.get("/api/v1/students", headers=_auth_header(teacher1["access_token"])).json()["items"]
    assert all(s["class_name"] in ("5th", "6th", "7th") for s in t1_students)

    # Filtering by unassigned class 10th must return 403
    t1_class10 = client.get(
        "/api/v1/students?class_name=10th",
        headers=_auth_header(teacher1["access_token"]),
    )
    assert t1_class10.status_code == 403

    # Find a 10th class student via teacher 2
    t2_students = client.get(
        "/api/v1/students?class_name=10th",
        headers=_auth_header(teacher2["access_token"]),
    ).json()["items"]
    class10_student_id = t2_students[0]["id"]

    # Teacher 1 cannot view, edit, manage fees, or generate WA links for Class 10th student
    assert (
        client.get(f"/api/v1/students/{class10_student_id}", headers=_auth_header(teacher1["access_token"])).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/fees/student/{class10_student_id}",
            headers=_auth_header(teacher1["access_token"]),
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/whatsapp/generate-link",
            json={"student_id": class10_student_id, "template_key": "fee_reminder"},
            headers=_auth_header(teacher1["access_token"]),
        ).status_code
        == 403
    )


def test_fees_plan_payment_pdf_receipt_defaulters_and_whatsapp_link(client: TestClient):
    teacher2 = _login(client, "verma@gyandeep.in", "Teacher@123")  # 8th, 9th, 10th

    # Meera Nair (8th, GYN-2026-010) has no fee plan yet
    res = client.get("/api/v1/students?search=Meera", headers=_auth_header(teacher2["access_token"]))
    meera = res.json()["items"][0]
    assert meera["has_fee_plan"] is False

    # Set flexible monthly fee plan: 1200 x 10 = 12000, discount 1000 => total 11000
    plan_resp = client.put(
        f"/api/v1/fees/student/{meera['id']}/plan",
        json={
            "academic_year": "2026-27",
            "fee_type": "monthly",
            "monthly_amount": 1200,
            "duration_months": 10,
            "discount_amount": 1000,
            "notes": "Sibling discount",
        },
        headers=_auth_header(teacher2["access_token"]),
    )
    assert plan_resp.status_code == 200
    ledger = plan_resp.json()
    assert ledger["total_fees"] == 11000.0
    assert ledger["pending_fees"] == 11000.0

    # Overpayment is rejected
    overpay = client.post(
        f"/api/v1/fees/student/{meera['id']}/payments",
        json={
            "amount_paid": 15000,
            "payment_date": date.today().isoformat(),
            "payment_mode": "upi",
        },
        headers=_auth_header(teacher2["access_token"]),
    )
    assert overpay.status_code == 400

    # Record valid payment
    pay_resp = client.post(
        f"/api/v1/fees/student/{meera['id']}/payments",
        json={
            "amount_paid": 4000,
            "payment_date": date.today().isoformat(),
            "payment_mode": "upi",
            "reference_no": "UTR-991122",
            "note": "First installment",
        },
        headers=_auth_header(teacher2["access_token"]),
    )
    assert pay_resp.status_code == 201
    payment = pay_resp.json()
    assert payment["receipt_number"].startswith("GYN-REC-")

    # Download PDF receipt
    pdf_resp = client.get(
        f"/api/v1/fees/payments/{payment['id']}/receipt",
        headers=_auth_header(teacher2["access_token"]),
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")

    # Defaulters list includes Meera with pending 7000
    defaulters = client.get("/api/v1/fees/defaulters", headers=_auth_header(teacher2["access_token"])).json()
    meera_def = next(d for d in defaulters["items"] if d["student_id"] == meera["id"])
    assert meera_def["pending_fees"] == 7000.0

    # Generate WhatsApp reminder link
    wa_resp = client.post(
        "/api/v1/whatsapp/generate-link",
        json={"student_id": meera["id"], "template_key": "fee_reminder"},
        headers=_auth_header(teacher2["access_token"]),
    )
    assert wa_resp.status_code == 200
    wa_data = wa_resp.json()
    assert wa_data["wa_url"].startswith("https://wa.me/91")
    decoded = unquote(wa_data["wa_url"])
    assert "Meera Nair" in decoded
    assert "7,000" in decoded

    # Student self-service isolation check
    aarav = _login(client, "GYN-2026-001", "Student@123", "student")
    aarav_fees = client.get("/api/v1/fees/me", headers=_auth_header(aarav["access_token"]))
    assert aarav_fees.status_code == 200
    assert aarav_fees.json()["registration_no"] == "GYN-2026-001"
    # Aarav cannot view Meera's receipt!
    assert (
        client.get(
            f"/api/v1/fees/payments/{payment['id']}/receipt",
            headers=_auth_header(aarav["access_token"]),
        ).status_code
        == 403
    )


def test_dashboard_scoping_settings_and_deactivation(client: TestClient):
    owner = _login(client, "owner@gyandeep.in", "Admin@123")
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th, 6th, 7th

    owner_dash = client.get("/api/v1/dashboard/summary", headers=_auth_header(owner["access_token"])).json()
    t1_dash = client.get("/api/v1/dashboard/summary", headers=_auth_header(teacher1["access_token"])).json()

    assert owner_dash["scoped_classes"] == ["5th", "6th", "7th", "8th", "9th", "10th"]
    assert t1_dash["scoped_classes"] == ["5th", "6th", "7th"]
    assert t1_dash["total_approved_students"] < owner_dash["total_approved_students"]
    assert len(t1_dash["monthly_fee_collection"]) == 6

    # Settings: teacher cannot update institute settings, super admin can
    pub = client.get("/api/v1/settings/public").json()
    assert pub["coaching_name"] == "Gyandeep Coaching Classes"
    assert (
        client.put(
            "/api/v1/settings",
            json={
                "coaching_name": "Hack",
                "tagline": "Tag",
                "phone": "1234567890",
                "whatsapp_number": "919876543210",
                "email": "test@gyandeep.in",
                "address": "Addr",
                "academic_year": "2026-27",
            },
            headers=_auth_header(teacher1["access_token"]),
        ).status_code
        == 403
    )

    # Deactivating Aarav blocks student login
    aarav_row = client.get(
        "/api/v1/students?search=GYN-2026-001",
        headers=_auth_header(owner["access_token"]),
    ).json()["items"][0]

    deact = client.patch(
        f"/api/v1/students/{aarav_row['id']}/status",
        json={"is_active": False},
        headers=_auth_header(owner["access_token"]),
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    blocked = client.post(
        "/api/v1/auth/login",
        json={"identifier": "GYN-2026-001", "password": "Student@123", "portal_type": "student"},
    )
    assert blocked.status_code == 403


def test_no_code_super_admin_profile_password_settings_and_teacher_delete(client: TestClient):
    owner = _login(client, "owner@gyandeep.in", "Admin@123")
    hdr = _auth_header(owner["access_token"])

    # Update Super Admin profile (Name, Email, Phone)
    prof_resp = client.patch(
        "/api/v1/auth/profile",
        json={
            "full_name": "Acharya Rajeshwar",
            "email": "director@gyandeep.in",
            "phone": "9800000999",
        },
        headers=hdr,
    )
    assert prof_resp.status_code == 200, prof_resp.text
    assert prof_resp.json()["full_name"] == "Acharya Rajeshwar"
    assert prof_resp.json()["email"] == "director@gyandeep.in"

    # Change Password reliably
    pw_resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Admin@123", "new_password": "NewStrongPassword@99"},
        headers=hdr,
    )
    assert pw_resp.status_code == 200

    # Old password fails, new email + new password succeeds
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"identifier": "director@gyandeep.in", "password": "Admin@123"},
        ).status_code
        == 401
    )
    re_login = _login(client, "director@gyandeep.in", "NewStrongPassword@99", "staff")
    new_hdr = _auth_header(re_login["access_token"])

    # Update coaching details dynamically reflected in /settings/public
    upd_settings = client.put(
        "/api/v1/settings",
        json={
            "coaching_name": "Gyandeep Gurukul",
            "tagline": "Excellence 5th to 10th",
            "phone": "+91 99999 11111",
            "whatsapp_number": "919999911111",
            "email": "hello@gyandeepgurukul.in",
            "address": "101 Knowledge Park",
            "academic_year": "2026-27",
        },
        headers=new_hdr,
    )
    assert upd_settings.status_code == 200
    pub = client.get("/api/v1/settings/public").json()
    assert pub["coaching_name"] == "Gyandeep Gurukul"
    assert pub["address"] == "101 Knowledge Park"

    # Create and then remove a temporary teacher cleanly
    t_resp = client.post(
        "/api/v1/teachers",
        json={
            "full_name": "Temp Teacher",
            "email": "temp@gyandeep.in",
            "phone": "9811112233",
            "password": "TempPass@123",
            "title_prefix": "Sir",
            "assigned_classes": [],
        },
        headers=new_hdr,
    )
    assert t_resp.status_code == 201
    tid = t_resp.json()["id"]
    del_resp = client.delete(f"/api/v1/teachers/{tid}", headers=new_hdr)
    assert del_resp.status_code == 204


def test_notes_upload_class_rbac_download_and_whatsapp_notify(client: TestClient):
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th, 6th, 7th
    t1_hdr = _auth_header(teacher1["access_token"])

    # Teacher 1 cannot upload notes for Class 10th
    forbidden_upload = client.post(
        "/api/v1/notes",
        data={
            "title": "Illegal Note",
            "class_name": "10th",
            "subject": "Science",
            "notify_parents": "false",
        },
        files={"file": ("note.txt", BytesIO(b"hello notes"), "text/plain")},
        headers=t1_hdr,
    )
    assert forbidden_upload.status_code == 403

    # Teacher 1 uploads note for Class 7th with notify_parents=True
    ok_upload = client.post(
        "/api/v1/notes",
        data={
            "title": "Integers Worksheet",
            "description": "Solve all 15 questions",
            "class_name": "7th",
            "subject": "Mathematics",
            "notify_parents": "true",
        },
        files={"file": ("integers.txt", BytesIO(b"Integers practice sheet"), "text/plain")},
        headers=t1_hdr,
    )
    assert ok_upload.status_code == 201, ok_upload.text
    note_id = ok_upload.json()["note"]["id"]
    dispatch = ok_upload.json()["whatsapp_dispatch"]
    assert dispatch["mode_used"] == "wa_link_fallback"
    assert dispatch["total_recipients"] >= 1
    assert "Integers Worksheet" in unquote(dispatch["items"][0]["wa_url"])

    # Student in Class 10th sees only 10th notes and gets 403 on Class 7th note download
    aarav = _login(client, "GYN-2026-001", "Student@123", "student")
    s_hdr = _auth_header(aarav["access_token"])
    s_notes = client.get("/api/v1/notes", headers=s_hdr).json()
    assert len(s_notes) >= 1
    assert all(n["class_name"] == "10th" for n in s_notes)
    assert client.get(f"/api/v1/notes/{note_id}/download", headers=s_hdr).status_code == 403

    # Own Class 10th note downloads cleanly
    own_dl = client.get(f"/api/v1/notes/{s_notes[0]['id']}/download", headers=s_hdr)
    assert own_dl.status_code == 200
    assert own_dl.content.startswith(b"%PDF-")


def test_online_mcq_offline_marks_ranks_and_whatsapp_scores(client: TestClient):
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th-7th
    teacher2 = _login(client, "verma@gyandeep.in", "Teacher@123")   # 8th-10th
    t1_hdr = _auth_header(teacher1["access_token"])
    t2_hdr = _auth_header(teacher2["access_token"])

    # Teacher 2 creates an Online MCQ Test for Class 10th
    mcq_resp = client.post(
        "/api/v1/tests",
        json={
            "title": "Trigonometry Quick Quiz",
            "class_name": "10th",
            "subject": "Mathematics",
            "test_type": "online_mcq",
            "duration_minutes": 10,
            "marks_per_question": 5,
            "is_published": True,
            "questions": [
                {
                    "question_text": "sin(90 deg) equals?",
                    "option_a": "0",
                    "option_b": "1",
                    "option_c": "1/2",
                    "option_d": "undefined",
                    "correct_option": "B",
                },
                {
                    "question_text": "cos(0 deg) equals?",
                    "option_a": "1",
                    "option_b": "0",
                    "option_c": "-1",
                    "option_d": "2",
                    "correct_option": "A",
                },
            ],
        },
        headers=t2_hdr,
    )
    assert mcq_resp.status_code == 201, mcq_resp.text
    test_id = mcq_resp.json()["id"]
    assert mcq_resp.json()["total_marks"] == 10.0

    # Teacher 1 cannot read results for Class 10th test
    assert client.get(f"/api/v1/tests/{test_id}/results", headers=t1_hdr).status_code == 403

    # Student Aarav (Class 10th) starts the test: correct_option MUST NOT be leaked
    aarav = _login(client, "GYN-2026-001", "Student@123", "student")
    s_hdr = _auth_header(aarav["access_token"])
    start_resp = client.post(f"/api/v1/tests/{test_id}/start", headers=s_hdr)
    assert start_resp.status_code == 200, start_resp.text
    start_data = start_resp.json()
    assert start_data["remaining_seconds"] > 0
    assert "correct_option" not in start_data["questions"][0]

    # Submit answers (1 correct, 1 wrong -> 5/10)
    q1_id = str(start_data["questions"][0]["id"])
    q2_id = str(start_data["questions"][1]["id"])
    submit_resp = client.post(
        f"/api/v1/tests/{test_id}/submit",
        json={"answers": {q1_id: "B", q2_id: "C"}, "auto_submitted": False},
        headers=s_hdr,
    )
    assert submit_resp.status_code == 200
    assert submit_resp.json()["marks_obtained"] == 5.0
    assert submit_resp.json()["percentage"] == 50.0

    # My Results shows the graded test with rank
    my_res = client.get("/api/v1/tests/my-results", headers=s_hdr).json()
    match = next(r for r in my_res if r["id"] == test_id)
    assert match["marks_obtained"] == 5.0
    assert match["rank"] == 1

    # Teacher 2 sends marks on WhatsApp (all graded students -> wa.me fallback + log)
    send_wa = client.post(
        f"/api/v1/tests/{test_id}/send-marks-whatsapp",
        json={"send_all": True},
        headers=t2_hdr,
    )
    assert send_wa.status_code == 200
    assert send_wa.json()["total_recipients"] == 1
    assert "5 / 10" in unquote(send_wa.json()["items"][0]["wa_url"])

    # Teacher 1 creates an Offline Paper test for Class 7th and records manual marks
    off_resp = client.post(
        "/api/v1/tests",
        json={
            "title": "Class 7th Science Paper",
            "class_name": "7th",
            "subject": "Science",
            "test_type": "offline_paper",
            "total_marks": 20,
            "is_published": True,
        },
        headers=t1_hdr,
    )
    assert off_resp.status_code == 201
    off_id = off_resp.json()["id"]
    aditya = client.get("/api/v1/students?search=GYN-2026-005", headers=t1_hdr).json()["items"][0]

    # Reject marks > total_marks
    bad_marks = client.post(
        f"/api/v1/tests/{off_id}/offline-marks",
        json={"entries": [{"student_id": aditya["id"], "marks_obtained": 25}]},
        headers=t1_hdr,
    )
    assert bad_marks.status_code == 400

    good_marks = client.post(
        f"/api/v1/tests/{off_id}/offline-marks",
        json={"entries": [{"student_id": aditya["id"], "marks_obtained": 18, "remarks": "Well done"}]},
        headers=t1_hdr,
    )
    assert good_marks.status_code == 200
    assert good_marks.json()["class_average"] == 18.0
    assert good_marks.json()["rows"][0]["rank"] == 1


def test_whatsapp_bulk_fallback_logs_and_announcements_rbac(client: TestClient):
    owner = _login(client, "owner@gyandeep.in", "Admin@123")
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th-7th
    aarav = _login(client, "GYN-2026-001", "Student@123", "student")  # 10th

    o_hdr = _auth_header(owner["access_token"])
    t1_hdr = _auth_header(teacher1["access_token"])
    s_hdr = _auth_header(aarav["access_token"])

    # Bulk WhatsApp to pending-fee parents (Teacher 1 scoped strictly to 5th-7th!)
    bulk_resp = client.post(
        "/api/v1/whatsapp/send-bulk",
        json={"audience": "pending_fees", "template_key": "fee_reminder"},
        headers=t1_hdr,
    )
    assert bulk_resp.status_code == 200
    bulk_data = bulk_resp.json()
    assert bulk_data["mode_used"] == "wa_link_fallback"
    assert all(item["class_name"] in ("5th", "6th", "7th") for item in bulk_data["items"])

    # Logs endpoint returns scoped logs
    logs = client.get("/api/v1/whatsapp/logs", headers=t1_hdr).json()
    assert len(logs) >= 1
    assert all(row["class_name"] in ("5th", "6th", "7th") for row in logs)

    # Announcements RBAC: Teacher 1 cannot broadcast globally (target_class=None) or to Class 10th
    assert (
        client.post(
            "/api/v1/announcements",
            json={"title": "Global Attempt", "body": "Not allowed for teacher", "target_class": None},
            headers=t1_hdr,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/announcements",
            json={"title": "Class 10 Attempt", "body": "Wrong class", "target_class": "10th"},
            headers=t1_hdr,
        ).status_code
        == 403
    )

    # Teacher 1 posts for Class 7th; Super Admin posts global
    assert (
        client.post(
            "/api/v1/announcements",
            json={"title": "Class 7 Lab", "body": "Bring geometry box tomorrow.", "target_class": "7th"},
            headers=t1_hdr,
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/announcements",
            json={"title": "Republic Day Holiday", "body": "Institute closed on 26 Jan.", "target_class": None, "priority": "important"},
            headers=o_hdr,
        ).status_code
        == 201
    )

    # Class 10th student sees global + Class 10th notices, NEVER Class 7th notice
    s_notices = client.get("/api/v1/announcements", headers=s_hdr).json()
    titles = [n["title"] for n in s_notices]
    assert "Republic Day Holiday" in titles
    assert "Class 7 Lab" not in titles


def test_relative_report_card_strength_analysis_and_doubts_forum(client: TestClient):
    teacher1 = _login(client, "sharma@gyandeep.in", "Teacher@123")  # 5th-7th
    teacher2 = _login(client, "verma@gyandeep.in", "Teacher@123")   # 8th-10th
    aarav = _login(client, "GYN-2026-001", "Student@123", "student")  # Class 10th
    aditya = _login(client, "GYN-2026-005", "Student@123", "student")  # Class 7th

    t1_hdr = _auth_header(teacher1["access_token"])
    t2_hdr = _auth_header(teacher2["access_token"])
    a_hdr = _auth_header(aarav["access_token"])
    ad_hdr = _auth_header(aditya["access_token"])

    # Student Aarav fetches his relative report card
    my_card_resp = client.get("/api/v1/tests/my-report-card", headers=a_hdr)
    assert my_card_resp.status_code == 200, my_card_resp.text
    card = my_card_resp.json()
    assert card["total_tests_taken"] >= 2
    assert card["overall_class_rank"] is not None
    assert len(card["weekly_graph"]) >= 1
    assert len(card["monthly_graph"]) >= 1
    assert len(card["yearly_graph"]) >= 2
    # Seeded data gives Aarav Mathematics (46 vs 42 avg -> Strong) and English (26 vs 31 avg -> Weak)
    assert "Mathematics" in card["strong_subjects"]
    assert "English" in card["weak_subjects"]

    # Teacher 2 accesses Aarav's report card via /api/tests/student/{id}/report-card
    aarav_id = card["student_id"]
    staff_card = client.get(f"/api/tests/student/{aarav_id}/report-card", headers=t2_hdr)
    assert staff_card.status_code == 200
    assert staff_card.json()["student_name"] == "Aarav Kumar"

    # Teacher 1 (5th-7th) is blocked from Aarav's Class 10th report card (403)
    assert client.get(f"/api/tests/student/{aarav_id}/report-card", headers=t1_hdr).status_code == 403

    # Student Aarav cannot read Aditya's report card (403)
    assert client.get(f"/api/tests/student/{aarav_id}/report-card", headers=ad_hdr).status_code == 403

    # Doubts Q&A Forum via /api/doubts and /api/v1/doubts
    post_doubt = client.post(
        "/api/doubts",
        json={
            "subject": "Mathematics",
            "question_text": "How do we find roots by completing the square?",
        },
        headers=a_hdr,
    )
    assert post_doubt.status_code == 201, post_doubt.text
    doubt_id = post_doubt.json()["id"]
    assert post_doubt.json()["status"] == "open"
    assert post_doubt.json()["class_name"] == "10th"

    # Class 7th student Aditya cannot see Class 10th doubt
    ad_doubts = client.get("/api/doubts", headers=ad_hdr).json()
    assert all(d["id"] != doubt_id for d in ad_doubts)

    # Teacher 1 (5th-7th) cannot answer Class 10th doubt (403)
    assert (
        client.patch(
            f"/api/doubts/{doubt_id}/answer",
            json={"answer_text": "Unauthorized reply"},
            headers=t1_hdr,
        ).status_code
        == 403
    )

    # Teacher 2 (8th-10th) answers Aarav's doubt
    ans_resp = client.patch(
        f"/api/doubts/{doubt_id}/answer",
        json={"answer_text": "Divide by coefficient of x^2, then add (b/2a)^2 to both sides."},
        headers=t2_hdr,
    )
    assert ans_resp.status_code == 200
    assert ans_resp.json()["status"] == "answered"
    assert "Verma" in ans_resp.json()["answered_by_name"]

    # Student sees answered doubt immediately
    a_doubts = client.get("/api/v1/doubts?mine_only=true", headers=a_hdr).json()
    mine = next(d for d in a_doubts if d["id"] == doubt_id)
    assert mine["status"] == "answered"
    assert "completing" in mine["question_text"] or "coefficient" in mine["answer_text"]



