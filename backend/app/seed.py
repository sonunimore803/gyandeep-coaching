from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import json

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import Base  # noqa: F401
from app.modules.announcements.models import Announcement
from app.modules.doubts.models import Doubt
from app.modules.fees.models import FeePayment, StudentFeePlan
from app.modules.notes.models import Note
from app.modules.settings.models import CoachingSetting
from app.modules.students.models import ApprovalStatus, Student
from app.modules.tests.models import Test, TestAttempt, TestQuestion
from app.modules.users.models import TeacherClassAssignment, User, UserRole
from app.modules.whatsapp.models import WhatsAppTemplate


DEFAULT_TEMPLATES = [
    {
        "key": "fee_reminder",
        "title": "Fee Payment Reminder",
        "category": "fees",
        "meta_template_name": "gyandeep_fee_reminder",
        "body": (
            "Namaste {parent_name} ji,\n"
            "This is a gentle fee reminder from *{coaching_name}*.\n\n"
            "Student: *{student_name}* (Class {class})\n"
            "Registration ID: {registration_no}\n"
            "Total Session Fees: ₹{total_fees}\n"
            "Total Paid: ₹{total_paid}\n"
            "Pending Balance: *₹{pending_amount}*\n\n"
            "Kindly clear the pending fee at your earliest convenience. Thank you!"
        ),
    },
    {
        "key": "payment_received",
        "title": "Fee Payment Receipt Confirmation",
        "category": "fees",
        "meta_template_name": "gyandeep_payment_received",
        "body": (
            "Namaste {parent_name} ji,\n"
            "Thank you! We have received the fee payment at *{coaching_name}*.\n\n"
            "Student: *{student_name}* (Class {class})\n"
            "Receipt No: *{receipt_no}*\n"
            "Amount Received: *₹{paid_amount}*\n"
            "Remaining Balance: ₹{pending_amount}\n\n"
            "Thank you for your continued trust in Gyandeep Coaching Classes."
        ),
    },
    {
        "key": "admission_approved",
        "title": "Admission Approved Welcome",
        "category": "admissions",
        "meta_template_name": "gyandeep_admission_approved",
        "body": (
            "Namaste {parent_name} ji,\n"
            "Warm welcome to *{coaching_name}*!\n\n"
            "Admission for *{student_name}* (Class {class}) has been *APPROVED*.\n"
            "Registration ID: *{registration_no}*\n\n"
            "You can log in to the Student/Parent Portal using this Registration ID to view fee status and download official PDF receipts."
        ),
    },
    {
        "key": "test_marks",
        "title": "Test Result & Marks Update",
        "category": "tests",
        "meta_template_name": "gyandeep_test_marks",
        "body": (
            "Namaste {parent_name} ji,\n"
            "Test Result update from *{coaching_name}*:\n\n"
            "Student: *{student_name}* (Class {class})\n"
            "Test: *{test_title}* ({subject})\n"
            "Marks Scored: *{marks} / {total_marks}*\n"
            "Class Rank: *{rank}*\n\n"
            "Keep encouraging your ward! Regards,\n"
            "{coaching_name}"
        ),
    },
    {
        "key": "notes_uploaded",
        "title": "New Study Notes Notification",
        "category": "notes",
        "meta_template_name": "gyandeep_notes_uploaded",
        "body": (
            "Namaste {parent_name} ji,\n"
            "New study notes have been uploaded on *{coaching_name}* Student Portal!\n\n"
            "Class: *{class}*\n"
            "Subject: *{subject}*\n"
            "Topic: *{note_title}*\n\n"
            "Please remind {student_name} to check 'My Notes' in the student portal."
        ),
    },
    {
        "key": "general_announcement",
        "title": "General Notice / Announcement",
        "category": "announcements",
        "meta_template_name": "gyandeep_general_notice",
        "body": (
            "Namaste {parent_name} ji,\n"
            "Update from *{coaching_name}* regarding *{student_name}* (Class {class}):\n\n"
            "{custom_note}\n\n"
            "Regards,\n"
            "{coaching_name}"
        ),
    },
]


def _months_ago_date(months_back: int, day: int = 10) -> date:
    today = date.today()
    year = today.year
    month = today.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    safe_day = min(day, 28)
    return date(year, month, safe_day)


def _ensure_sample_note_pdf(filename: str, heading: str, lines: list[str]) -> tuple[str, int]:
    notes_dir = settings.upload_path / "notes"
    notes_dir.mkdir(parents=True, exist_ok=True)
    dest = notes_dir / filename
    if not dest.exists():
        c = canvas.Canvas(str(dest), pagesize=A4)
        c.setFont("Helvetica-Bold", 16)
        c.drawString(50, 780, "Gyandeep Coaching Classes - Study Notes")
        c.setFont("Helvetica-Bold", 13)
        c.drawString(50, 750, heading)
        c.setFont("Helvetica", 11)
        y = 720
        for line in lines:
            c.drawString(50, y, line)
            y -= 20
        c.showPage()
        c.save()
    return f"/uploads/notes/{filename}", dest.stat().st_size


def run_seed(db: Session) -> None:
    # 1. Coaching settings
    if not db.query(CoachingSetting).first():
        db.add(
            CoachingSetting(
                coaching_name="Gyandeep Coaching Classes",
                tagline="ज्ञान का दीप, सफलता की राह • Excellence for Class 5th to 10th",
                phone="+91 9039743948",
                whatsapp_number="919039743948",
                email="thimanshu8909@gmail.com",
                address="Himanshu Tiwari, Nahru Nagar Indore, Madhya Pradesh, India",
                academic_year="2026-27",
            )
        )
        db.flush()

    # 2. WhatsApp templates
    for tpl in DEFAULT_TEMPLATES:
        if not db.query(WhatsAppTemplate).filter(WhatsAppTemplate.key == tpl["key"]).first():
            db.add(WhatsAppTemplate(**tpl))
    db.flush()

    # 3. Super Admin (preserve existing Super Admin if already created/customized)
    owner = db.query(User).filter(User.role == UserRole.SUPER_ADMIN.value).first()
    if not owner:
        owner = User(
            full_name="Himanshu Tiwari",
            email="thimanshu8909@gmail.com",
            phone="919039743948",
            password_hash=hash_password("Himanshu@7440"),
            role=UserRole.SUPER_ADMIN.value,
            is_active=True,
        )
        db.add(owner)
        db.flush()

    # 4. Two Teachers + 1-Teacher-Per-Class Allocation (5th-7th -> Sharma Sir, 8th-10th -> Verma Mam)
    teacher1 = db.query(User).filter(User.email == "sharma@gyandeep.in").first()
    if not teacher1:
        teacher1 = User(
            full_name="Vikram Sharma",
            email="sharma@gyandeep.in",
            phone="919811001101",
            password_hash=hash_password("Teacher@123"),
            role=UserRole.TEACHER.value,
            title_prefix="Sir",
            is_active=True,
        )
        db.add(teacher1)
        db.flush()

    teacher2 = db.query(User).filter(User.email == "verma@gyandeep.in").first()
    if not teacher2:
        teacher2 = User(
            full_name="Priya Verma",
            email="verma@gyandeep.in",
            phone="919811001102",
            password_hash=hash_password("Teacher@123"),
            role=UserRole.TEACHER.value,
            title_prefix="Mam",
            is_active=True,
        )
        db.add(teacher2)
        db.flush()

    desired_map = {
        "5th": teacher1.id,
        "6th": teacher1.id,
        "7th": teacher1.id,
        "8th": teacher2.id,
        "9th": teacher2.id,
        "10th": teacher2.id,
    }
    for cls_name, tid in desired_map.items():
        if not db.query(TeacherClassAssignment).filter(TeacherClassAssignment.class_name == cls_name).first():
            db.add(
                TeacherClassAssignment(
                    class_name=cls_name,
                    teacher_id=tid,
                    assigned_by=owner.id,
                )
            )
    db.flush()

    # 5. Sample Students + Fee Plans + Fee Payments
    if db.query(Student).count() == 0:
        sample_students = [
            {
                "reg_no": "GYN-2026-001",
                "name": "Aarav Kumar",
                "cls": "10th",
                "school": "St. Xavier's High School",
                "parent": "Suresh Kumar",
                "wa": "919822001001",
                "addr": "14 Shastri Nagar, Near Bus Stand",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("full_year", None, None, 18000, 1000, "Merit scholarship discount Rs. 1,000"),
                "payments": [
                    ("GYN-REC-2026-0001", 6000, _months_ago_date(4, 12), "upi", "UPI-40291837", "1st Installment"),
                    ("GYN-REC-2026-0002", 5000, _months_ago_date(1, 15), "bank", "NEFT-883920", "2nd Installment"),
                ],
            },
            {
                "reg_no": "GYN-2026-002",
                "name": "Ananya Singh",
                "cls": "10th",
                "school": "Delhi Public School",
                "parent": "Rajendra Singh",
                "wa": "919822001002",
                "addr": "Plot 42, Civil Lines",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("full_year", None, None, 18000, 0, "Full session annual package"),
                "payments": [
                    ("GYN-REC-2026-0003", 10000, _months_ago_date(3, 8), "upi", "UPI-55201944", "Half annual payment"),
                    ("GYN-REC-2026-0004", 8000, _months_ago_date(0, 5), "cash", None, "Final balance cleared"),
                ],
            },
            {
                "reg_no": "GYN-2026-003",
                "name": "Rohan Gupta",
                "cls": "9th",
                "school": "Kendriya Vidyalaya",
                "parent": "Manoj Gupta",
                "wa": "919822001003",
                "addr": "22 Patel Chowk",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("monthly", 1500, 10, 15000, 0, "10-month academic batch"),
                "payments": [
                    ("GYN-REC-2026-0005", 3000, _months_ago_date(3, 10), "cash", None, "Months 1-2"),
                    ("GYN-REC-2026-0006", 3000, _months_ago_date(2, 11), "upi", "UPI-61829011", "Months 3-4"),
                ],
            },
            {
                "reg_no": "GYN-2026-004",
                "name": "Kavya Tiwari",
                "cls": "8th",
                "school": "Saraswati Vidya Mandir",
                "parent": "Alok Tiwari",
                "wa": "919822001004",
                "addr": "House 8, Ganga Vihar Colony",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("monthly", 1300, 10, 13000, 500, "Early bird concession Rs. 500"),
                "payments": [
                    ("GYN-REC-2026-0007", 6500, _months_ago_date(2, 18), "upi", "UPI-77123409", "First half fee"),
                ],
            },
            {
                "reg_no": "GYN-2026-005",
                "name": "Aditya Yadav",
                "cls": "7th",
                "school": "Modern Academy",
                "parent": "Ramesh Yadav",
                "wa": "919822001005",
                "addr": "Sector 3, Subhash Nagar",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("monthly", 1100, 10, 11000, 0, None),
                "payments": [
                    ("GYN-REC-2026-0008", 5500, _months_ago_date(4, 14), "cash", None, "Term 1"),
                    ("GYN-REC-2026-0009", 5500, _months_ago_date(1, 9), "upi", "UPI-88920144", "Term 2 full settled"),
                ],
            },
            {
                "reg_no": "GYN-2026-006",
                "name": "Diya Joshi",
                "cls": "6th",
                "school": "St. Mary's Convent",
                "parent": "Prakash Joshi",
                "wa": "919822001006",
                "addr": "19 Gandhi Marg",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("monthly", 1000, 10, 10000, 0, None),
                "payments": [
                    ("GYN-REC-2026-0010", 4000, _months_ago_date(2, 6), "bank", "IMPS-330192", "First 4 months"),
                ],
            },
            {
                "reg_no": "GYN-2026-007",
                "name": "Vivaan Patel",
                "cls": "5th",
                "school": "Sunrise Public School",
                "parent": "Deepak Patel",
                "wa": "919822001007",
                "addr": "7B Laxmi Nagar",
                "status": ApprovalStatus.APPROVED.value,
                "plan": ("full_year", None, None, 9500, 500, "Sibling discount applied"),
                "payments": [
                    ("GYN-REC-2026-0011", 5000, _months_ago_date(0, 3), "cash", None, "Admission installment"),
                ],
            },
            {
                "reg_no": "GYN-2026-008",
                "name": "Ishita Dubey",
                "cls": "10th",
                "school": "Bharati Vidyapeeth",
                "parent": "Sanjay Dubey",
                "wa": "919822001008",
                "addr": "55 Ashok Nagar",
                "status": ApprovalStatus.PENDING.value,
                "plan": None,
                "payments": [],
            },
            {
                "reg_no": "GYN-2026-009",
                "name": "Kabir Chauhan",
                "cls": "6th",
                "school": "City Montessori School",
                "parent": "Narendra Chauhan",
                "wa": "919822001009",
                "addr": "31 Ram Bagh Road",
                "status": ApprovalStatus.PENDING.value,
                "plan": None,
                "payments": [],
            },
            {
                "reg_no": "GYN-2026-010",
                "name": "Meera Nair",
                "cls": "8th",
                "school": "Ryan International",
                "parent": "Sreejith Nair",
                "wa": "919822001010",
                "addr": "108 Tagore Town",
                "status": ApprovalStatus.APPROVED.value,
                "plan": None,
                "payments": [],
            },
        ]

        student_pw_hash = hash_password("Student@123")
        for idx, item in enumerate(sample_students):
            user = User(
                full_name=item["name"],
                email=None,
                phone=item["wa"],
                password_hash=student_pw_hash,
                role=UserRole.STUDENT.value,
                is_active=True,
            )
            db.add(user)
            db.flush()

            is_approved = item["status"] == ApprovalStatus.APPROVED.value
            student = Student(
                user_id=user.id,
                registration_no=item["reg_no"],
                student_name=item["name"],
                class_name=item["cls"],
                school_name=item["school"],
                parent_name=item["parent"],
                parent_whatsapp=item["wa"],
                address=item["addr"],
                approval_status=item["status"],
                approved_by=owner.id if is_approved else None,
                approved_at=datetime.now(timezone.utc) - timedelta(days=30 - idx) if is_approved else None,
                is_active=True,
            )
            db.add(student)
            db.flush()

            if item["plan"]:
                ftype, m_amt, d_mos, base_f, disc_f, note = item["plan"]
                net_total = Decimal(base_f) - Decimal(disc_f)
                fee_plan = StudentFeePlan(
                    student_id=student.id,
                    academic_year="2026-27",
                    fee_type=ftype,
                    monthly_amount=Decimal(m_amt) if m_amt is not None else None,
                    duration_months=d_mos,
                    base_fees=Decimal(base_f),
                    discount_amount=Decimal(disc_f),
                    total_fees=net_total,
                    notes=note,
                    updated_by=owner.id,
                )
                db.add(fee_plan)
                db.flush()

                for rec_no, amt, pay_dt, mode, ref_no, pay_note in item["payments"]:
                    db.add(
                        FeePayment(
                            receipt_number=rec_no,
                            student_id=student.id,
                            fee_plan_id=fee_plan.id,
                            amount_paid=Decimal(amt),
                            payment_date=pay_dt,
                            payment_mode=mode,
                            reference_no=ref_no,
                            note=pay_note,
                            recorded_by=owner.id,
                        )
                    )

    # 6. Sample Study Notes (idempotent)
    if db.query(Note).count() == 0:
        url1, sz1 = _ensure_sample_note_pdf(
            "sample_class10_light_reflection.pdf",
            "Class 10th Science - Chapter: Light (Reflection & Refraction)",
            [
                "1. Laws of Reflection: Angle of incidence = Angle of reflection.",
                "2. Mirror Formula: 1/f = 1/v + 1/u",
                "3. Magnification (m) = -v/u = h_i / h_o",
                "4. Lens Formula: 1/f = 1/v - 1/u",
                "5. Power of Lens (P) = 1 / f(in meters) Dioptre (D)",
            ],
        )
        url2, sz2 = _ensure_sample_note_pdf(
            "sample_class10_quadratic_equations.pdf",
            "Class 10th Mathematics - Quadratic Equations Formula Sheet",
            [
                "Standard Form: ax^2 + bx + c = 0 (a != 0)",
                "Discriminant: D = b^2 - 4ac",
                "Quadratic Formula: x = (-b +/- sqrt(D)) / (2a)",
                "D > 0: Two distinct real roots | D = 0: Equal real roots",
            ],
        )
        url3, sz3 = _ensure_sample_note_pdf(
            "sample_class7_fractions_decimals.pdf",
            "Class 7th Mathematics - Fractions & Decimals Revision Notes",
            [
                "Proper fraction: Numerator < Denominator (e.g., 3/5).",
                "Improper fraction: Numerator >= Denominator (e.g., 7/4).",
                "Reciprocal of a/b is b/a.",
                "Practice 10 solved examples before Friday's class test.",
            ],
        )
        db.add_all(
            [
                Note(
                    title="Light: Reflection & Refraction Key Formulas",
                    description="Complete NCERT Chapter 10 quick revision sheet with mirror and lens sign conventions.",
                    class_name="10th",
                    subject="Science",
                    file_url=url1,
                    file_name="Class10_Science_Light_Notes.pdf",
                    file_type="pdf",
                    file_size=sz1,
                    uploaded_by=teacher2.id,
                ),
                Note(
                    title="Quadratic Equations Formula & Practice Sheet",
                    description="Important board exam formulas and discriminant rules.",
                    class_name="10th",
                    subject="Mathematics",
                    file_url=url2,
                    file_name="Class10_Maths_Quadratic_Notes.pdf",
                    file_type="pdf",
                    file_size=sz2,
                    uploaded_by=teacher2.id,
                ),
                Note(
                    title="Fractions & Decimals Concept Sheet",
                    description="Step-by-step solved examples for Class 7th Foundation batch.",
                    class_name="7th",
                    subject="Mathematics",
                    file_url=url3,
                    file_name="Class7_Maths_Fractions.pdf",
                    file_type="pdf",
                    file_size=sz3,
                    uploaded_by=teacher1.id,
                ),
            ]
        )
        db.flush()

    # 7. Sample Online MCQ Test + Offline Test (idempotent)
    if db.query(Test).count() == 0:
        mcq_test = Test(
            title="Science Board Prep Quiz: Light & Optics",
            class_name="10th",
            subject="Science",
            test_type="online_mcq",
            duration_minutes=15,
            marks_per_question=Decimal("2.00"),
            total_marks=Decimal("8.00"),
            scheduled_at=datetime.now(timezone.utc),
            is_published=True,
            created_by=teacher2.id,
        )
        db.add(mcq_test)
        db.flush()

        q1 = TestQuestion(
            test_id=mcq_test.id,
            question_text="What is the SI unit of power of a lens?",
            option_a="Watt",
            option_b="Dioptre",
            option_c="Joule",
            option_d="Newton",
            correct_option="B",
            order_index=1,
        )
        q2 = TestQuestion(
            test_id=mcq_test.id,
            question_text="Which mirror is always used as a rear-view mirror in vehicles?",
            option_a="Concave mirror",
            option_b="Plane mirror",
            option_c="Convex mirror",
            option_d="Parabolic mirror",
            correct_option="C",
            order_index=2,
        )
        q3 = TestQuestion(
            test_id=mcq_test.id,
            question_text="The focal length of a plane mirror is:",
            option_a="Zero",
            option_b="Infinity",
            option_c="10 cm",
            option_d="-1",
            correct_option="B",
            order_index=3,
        )
        q4 = TestQuestion(
            test_id=mcq_test.id,
            question_text="In a concave mirror, when an object is at focus (F), the image forms at:",
            option_a="Center of curvature (C)",
            option_b="Between F and C",
            option_c="Infinity",
            option_d="Behind the mirror",
            correct_option="C",
            order_index=4,
        )
        db.add_all([q1, q2, q3, q4])
        db.flush()

        ananya = db.query(Student).filter(Student.registration_no == "GYN-2026-002").first()
        aarav = db.query(Student).filter(Student.registration_no == "GYN-2026-001").first()
        if ananya:
            db.add(
                TestAttempt(
                    test_id=mcq_test.id,
                    student_id=ananya.id,
                    started_at=datetime.now(timezone.utc) - timedelta(hours=2),
                    submitted_at=datetime.now(timezone.utc) - timedelta(hours=1, minutes=50),
                    answers_json=json.dumps({str(q1.id): "B", str(q2.id): "C", str(q3.id): "B", str(q4.id): "C"}),
                    correct_count=4,
                    wrong_count=0,
                    marks_obtained=Decimal("8.00"),
                    status="submitted",
                )
            )

        # Sample Class 10th Offline Tests across different dates for Weekly/Monthly/Yearly Relative Report Card
        maths_off = Test(
            title="Class 10th Quadratic Equations Test",
            class_name="10th",
            subject="Mathematics",
            test_type="offline_paper",
            duration_minutes=None,
            marks_per_question=Decimal("1.00"),
            total_marks=Decimal("50.00"),
            scheduled_at=datetime.now(timezone.utc) - timedelta(days=35),
            is_published=True,
            created_by=teacher2.id,
        )
        eng_off = Test(
            title="Class 10th English Grammar & Comprehension",
            class_name="10th",
            subject="English",
            test_type="offline_paper",
            duration_minutes=None,
            marks_per_question=Decimal("1.00"),
            total_marks=Decimal("40.00"),
            scheduled_at=datetime.now(timezone.utc) - timedelta(days=8),
            is_published=True,
            created_by=teacher2.id,
        )
        db.add_all([maths_off, eng_off])
        db.flush()

        if aarav and ananya:
            db.add_all(
                [
                    TestAttempt(
                        test_id=maths_off.id,
                        student_id=aarav.id,
                        started_at=datetime.now(timezone.utc) - timedelta(days=35),
                        submitted_at=datetime.now(timezone.utc) - timedelta(days=34),
                        marks_obtained=Decimal("46.00"),
                        remarks="Strong algebra steps!",
                        status="graded",
                    ),
                    TestAttempt(
                        test_id=maths_off.id,
                        student_id=ananya.id,
                        started_at=datetime.now(timezone.utc) - timedelta(days=35),
                        submitted_at=datetime.now(timezone.utc) - timedelta(days=34),
                        marks_obtained=Decimal("38.00"),
                        status="graded",
                    ),
                    TestAttempt(
                        test_id=eng_off.id,
                        student_id=aarav.id,
                        started_at=datetime.now(timezone.utc) - timedelta(days=8),
                        submitted_at=datetime.now(timezone.utc) - timedelta(days=7),
                        marks_obtained=Decimal("26.00"),
                        remarks="Focus on essay structure & grammar.",
                        status="graded",
                    ),
                    TestAttempt(
                        test_id=eng_off.id,
                        student_id=ananya.id,
                        started_at=datetime.now(timezone.utc) - timedelta(days=8),
                        submitted_at=datetime.now(timezone.utc) - timedelta(days=7),
                        marks_obtained=Decimal("36.00"),
                        status="graded",
                    ),
                ]
            )

        offline_test = Test(
            title="Class 7th Weekly Maths Unit Test",
            class_name="7th",
            subject="Mathematics",
            test_type="offline_paper",
            duration_minutes=None,
            marks_per_question=Decimal("1.00"),
            total_marks=Decimal("25.00"),
            scheduled_at=datetime.now(timezone.utc) - timedelta(days=2),
            is_published=True,
            created_by=teacher1.id,
        )
        db.add(offline_test)
        db.flush()

        aditya = db.query(Student).filter(Student.registration_no == "GYN-2026-005").first()
        if aditya:
            db.add(
                TestAttempt(
                    test_id=offline_test.id,
                    student_id=aditya.id,
                    started_at=datetime.now(timezone.utc) - timedelta(days=2),
                    submitted_at=datetime.now(timezone.utc) - timedelta(days=1),
                    marks_obtained=Decimal("22.50"),
                    remarks="Excellent presentation and clear steps!",
                    status="graded",
                )
            )
        db.flush()

    # 8. Sample Announcements (idempotent)
    if db.query(Announcement).count() == 0:
        db.add_all(
            [
                Announcement(
                    title="Sunday Extra Doubt Clinic & Parent PTM",
                    body="All batches (Class 5th to 10th) will have a special doubt clearing session this Sunday from 9:00 AM to 11:30 AM. Parents are invited to discuss progress.",
                    target_class=None,
                    priority="important",
                    created_by=owner.id,
                ),
                Announcement(
                    title="Class 10th Board Science MCQ Test Live",
                    body="Verma Mam has published the Science Light & Optics MCQ quiz on the Student Portal. Please complete it before Saturday evening.",
                    target_class="10th",
                    priority="normal",
                    created_by=teacher2.id,
                ),
            ]
        )
        db.flush()

    # 9. Sample Doubts & Teacher Answers (idempotent)
    if db.query(Doubt).count() == 0:
        aarav = db.query(Student).filter(Student.registration_no == "GYN-2026-001").first()
        ananya = db.query(Student).filter(Student.registration_no == "GYN-2026-002").first()
        if aarav:
            db.add(
                Doubt(
                    student_id=aarav.id,
                    student_name=aarav.student_name,
                    class_name=aarav.class_name,
                    subject="Science",
                    question_text="Mam, why is the focal length of a convex mirror always taken as positive in New Cartesian sign convention?",
                    answer_text="Because the principal focus (F) of a convex mirror lies behind the mirror (to the right of the pole along the direction of incident light), so all distances measured to the right of the pole are positive.",
                    answered_by_id=teacher2.id,
                    answered_by_name=f"{teacher2.full_name} ({teacher2.title_prefix})",
                    status="answered",
                    answered_at=datetime.now(timezone.utc) - timedelta(hours=5),
                )
            )
        if ananya:
            db.add(
                Doubt(
                    student_id=ananya.id,
                    student_name=ananya.student_name,
                    class_name=ananya.class_name,
                    subject="Mathematics",
                    question_text="In Exercise 4.3, how do we verify when a quadratic equation has no real roots using discriminant D?",
                    status="open",
                )
            )

    db.commit()
    print("Gyandeep Coaching Classes database seeded successfully!")


if __name__ == "__main__":
    session = SessionLocal()
    try:
        run_seed(session)
    finally:
        session.close()
