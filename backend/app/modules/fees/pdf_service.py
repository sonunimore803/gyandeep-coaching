from io import BytesIO
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from app.core.config import settings
from app.modules.fees.models import FeePayment, StudentFeePlan
from app.modules.settings.models import CoachingSetting
from app.modules.students.models import Student

OBSIDIAN = colors.HexColor("#0B0B0F")
CHARCOAL = colors.HexColor("#1C1C22")
GOLD = colors.HexColor("#C89D28")
GOLD_LIGHT = colors.HexColor("#F5E7B8")
CREAM_BG = colors.HexColor("#FAF7EE")
TEXT_DARK = colors.HexColor("#18181B")
TEXT_MUTED = colors.HexColor("#52525B")
BORDER_SUBTLE = colors.HexColor("#E4DEC8")
SUCCESS_GREEN = colors.HexColor("#15803D")


def _number_to_words_indian(amount: float) -> str:
    ones = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ]
    tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

    def _two_digits(n: int) -> str:
        if n < 20:
            return ones[n]
        return (tens[n // 10] + (" " + ones[n % 10] if n % 10 else "")).strip()

    def _convert_int(n: int) -> str:
        if n == 0:
            return "Zero"
        parts: list[str] = []
        crore = n // 10_000_000
        n %= 10_000_000
        lakh = n // 100_000
        n %= 100_000
        thousand = n // 1000
        n %= 1000
        hundred = n // 100
        rem = n % 100
        if crore:
            parts.append(f"{_convert_int(crore)} Crore")
        if lakh:
            parts.append(f"{_two_digits(lakh)} Lakh")
        if thousand:
            parts.append(f"{_two_digits(thousand)} Thousand")
        if hundred:
            parts.append(f"{ones[hundred]} Hundred")
        if rem:
            parts.append(_two_digits(rem))
        return " ".join(parts).strip()

    rupees = int(round(amount))
    return f"Rupees {_convert_int(rupees)} Only"


def _fmt_inr(value: float) -> str:
    return f"Rs. {value:,.2f}"


def generate_fee_receipt_pdf(
    *,
    payment: FeePayment,
    student: Student,
    fee_plan: StudentFeePlan,
    total_paid_to_date: float,
    pending_balance: float,
    coaching: CoachingSetting | None,
) -> bytes:
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    coaching_name = coaching.coaching_name if coaching else "Gyandeep Coaching Classes"
    coaching_addr = coaching.address if coaching else "Main Market Road, Vidya Nagar"
    coaching_phone = coaching.phone if coaching else "+91 98765 43210"
    coaching_email = coaching.email if coaching else "contact@gyandeepcoaching.in"

    margin_x = 16 * mm
    card_w = width - 2 * margin_x

    # Outer border frame
    c.setStrokeColor(GOLD)
    c.setLineWidth(1.5)
    c.rect(margin_x, 18 * mm, card_w, height - 36 * mm, stroke=1, fill=0)

    # Dark Black & Gold Header Banner
    header_h = 36 * mm
    header_y = height - 18 * mm - header_h
    c.setFillColor(OBSIDIAN)
    c.rect(margin_x, header_y, card_w, header_h, stroke=0, fill=1)

    # Gold bottom accent line of header
    c.setStrokeColor(GOLD)
    c.setLineWidth(2)
    c.line(margin_x, header_y, margin_x + card_w, header_y)

    # Logo inside header
    logo_path: Path = settings.assets_path / "logo.png"
    text_x = margin_x + 8 * mm
    if logo_path.is_file():
        logo_size = 24 * mm
        c.drawImage(
            str(logo_path),
            margin_x + 7 * mm,
            header_y + 6 * mm,
            width=logo_size,
            height=logo_size,
            mask="auto",
            preserveAspectRatio=True,
        )
        text_x = margin_x + 35 * mm

    c.setFillColor(GOLD)
    c.setFont("Helvetica-Bold", 17)
    c.drawString(text_x, header_y + 23 * mm, coaching_name.upper())

    c.setFillColor(colors.HexColor("#E7E5E4"))
    c.setFont("Helvetica", 9)
    c.drawString(text_x, header_y + 16 * mm, coaching_addr[:75])
    c.drawString(text_x, header_y + 10.5 * mm, f"Phone: {coaching_phone}   |   Email: {coaching_email}")

    # Receipt Pill on top-right
    pill_w = 50 * mm
    pill_x = margin_x + card_w - pill_w - 6 * mm
    c.setFillColor(GOLD)
    c.roundRect(pill_x, header_y + 18 * mm, pill_w, 10 * mm, 2 * mm, stroke=0, fill=1)
    c.setFillColor(OBSIDIAN)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawCentredString(pill_x + pill_w / 2, header_y + 21.5 * mm, "OFFICIAL FEE RECEIPT")

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 9)
    c.drawRightString(margin_x + card_w - 6 * mm, header_y + 11.5 * mm, f"No: {payment.receipt_number}")
    c.setFont("Helvetica", 8.5)
    c.drawRightString(
        margin_x + card_w - 6 * mm,
        header_y + 6.5 * mm,
        f"Date: {payment.payment_date.strftime('%d %b %Y')}",
    )

    # Student Information Section
    cursor_y = header_y - 10 * mm
    c.setFillColor(CREAM_BG)
    c.setStrokeColor(BORDER_SUBTLE)
    c.setLineWidth(0.8)
    info_h = 38 * mm
    c.roundRect(margin_x + 6 * mm, cursor_y - info_h, card_w - 12 * mm, info_h, 2 * mm, stroke=1, fill=1)

    c.setFillColor(GOLD)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(margin_x + 11 * mm, cursor_y - 7 * mm, "STUDENT & PARENT DETAILS")

    left_col = margin_x + 11 * mm
    right_col = margin_x + card_w / 2 + 4 * mm

    rows_left = [
        ("Student Name:", student.student_name),
        ("Registration No:", student.registration_no),
        ("Class:", f"Class {student.class_name}"),
        ("School:", student.school_name[:34]),
    ]
    rows_right = [
        ("Parent / Guardian:", student.parent_name),
        ("Parent WhatsApp:", f"+{student.parent_whatsapp}"),
        ("Academic Session:", fee_plan.academic_year),
        ("Fee Plan Type:", "Monthly Plan" if fee_plan.fee_type == "monthly" else "Full-Year Plan"),
    ]

    row_y = cursor_y - 14.5 * mm
    for (lbl_l, val_l), (lbl_r, val_r) in zip(rows_left, rows_right):
        c.setFont("Helvetica-Bold", 8.5)
        c.setFillColor(TEXT_MUTED)
        c.drawString(left_col, row_y, lbl_l)
        c.drawString(right_col, row_y, lbl_r)

        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(TEXT_DARK)
        c.drawString(left_col + 29 * mm, row_y, val_l)
        c.drawString(right_col + 31 * mm, row_y, val_r)
        row_y -= 6.8 * mm

    # Payment Breakdown Table
    table_top = cursor_y - info_h - 10 * mm
    table_x = margin_x + 6 * mm
    table_w = card_w - 12 * mm

    c.setFillColor(OBSIDIAN)
    c.rect(table_x, table_top - 9 * mm, table_w, 9 * mm, stroke=0, fill=1)
    c.setFillColor(GOLD)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(table_x + 5 * mm, table_top - 6 * mm, "PARTICULARS")
    c.drawRightString(table_x + table_w - 5 * mm, table_top - 6 * mm, "AMOUNT (INR)")

    amount_paid_f = float(payment.amount_paid)
    total_fees_f = float(fee_plan.total_fees)

    line_items = [
        (f"Tuition Fee Payment ({fee_plan.academic_year})", _fmt_inr(amount_paid_f)),
        ("Payment Mode", payment.payment_mode.upper() + (f" (Ref: {payment.reference_no})" if payment.reference_no else "")),
        ("Total Applicable Session Fees", _fmt_inr(total_fees_f)),
        ("Total Paid to Date (Including This Receipt)", _fmt_inr(total_paid_to_date)),
        ("Remaining Pending Balance", _fmt_inr(pending_balance)),
    ]

    curr_y = table_top - 9 * mm
    row_h = 10 * mm
    for idx, (label, val) in enumerate(line_items):
        curr_y -= row_h
        if idx == 0:
            c.setFillColor(GOLD_LIGHT)
        elif idx % 2 == 1:
            c.setFillColor(colors.white)
        else:
            c.setFillColor(CREAM_BG)
        c.setStrokeColor(BORDER_SUBTLE)
        c.rect(table_x, curr_y, table_w, row_h, stroke=1, fill=1)

        c.setFillColor(TEXT_DARK if idx != 4 or pending_balance == 0 else colors.HexColor("#B91C1C"))
        if idx == 4 and pending_balance == 0:
            c.setFillColor(SUCCESS_GREEN)
        c.setFont("Helvetica-Bold" if idx in (0, 4) else "Helvetica", 9.5)
        c.drawString(table_x + 5 * mm, curr_y + 3.4 * mm, label)
        c.drawRightString(table_x + table_w - 5 * mm, curr_y + 3.4 * mm, val)

    # Amount in words & Note
    words_y = curr_y - 12 * mm
    c.setFillColor(TEXT_MUTED)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(table_x, words_y, "Amount Paid in Words:")
    c.setFillColor(TEXT_DARK)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(table_x + 38 * mm, words_y, _number_to_words_indian(amount_paid_f))

    if payment.note:
        c.setFillColor(TEXT_MUTED)
        c.setFont("Helvetica-Bold", 8.5)
        c.drawString(table_x, words_y - 7 * mm, "Remarks / Note:")
        c.setFillColor(TEXT_DARK)
        c.setFont("Helvetica", 9)
        c.drawString(table_x + 38 * mm, words_y - 7 * mm, payment.note[:85])

    # Signature & Footer
    sig_y = 44 * mm
    c.setStrokeColor(GOLD)
    c.setLineWidth(0.8)
    c.line(table_x + table_w - 55 * mm, sig_y, table_x + table_w, sig_y)
    c.setFillColor(TEXT_DARK)
    c.setFont("Helvetica-Bold", 9)
    c.drawCentredString(table_x + table_w - 27.5 * mm, sig_y - 5 * mm, "Authorized Signatory")
    c.setFont("Helvetica", 8)
    c.setFillColor(TEXT_MUTED)
    c.drawCentredString(table_x + table_w - 27.5 * mm, sig_y - 9.5 * mm, coaching_name)

    c.setFillColor(TEXT_MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(table_x, sig_y - 2 * mm, "Thank you for trusting Gyandeep Coaching Classes.")
    c.drawString(table_x, sig_y - 6.5 * mm, "This is a system-generated official fee receipt.")

    c.showPage()
    c.save()
    return buffer.getvalue()
