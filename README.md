# Gyandeep Coaching Classes — Coaching Management System

A production-ready, modular web application built for **Gyandeep Coaching Classes (ज्ञानदीप कोचिंग क्लासेस)** serving **Class 5th to 10th**, designed around its black-and-gold diya emblem with a dark obsidian + rich gold theme, light mode option, and Devanagari (Hindi + English) typography.

> **Complete Release (Phase 1 + Phase 2):** Full No-Code Super Admin Controls, JWT Auth & Strict Class RBAC, Teachers & Single-Teacher Class Allocation (`5th`–`10th`), Public & Admin Student Registration + Approval Workflow, Fees Management + Defaulters + Printable Official PDF Receipts, Class Study Notes, Online MCQ Timed Tests + Offline Marks + Ranks, Meta WhatsApp Business Cloud API Bulk Messaging + Automatic `wa.me` Fallback & Message Logs, and Announcements.  
> See [PLAN.md](./PLAN.md) for the complete architecture blueprint.

---

## Core Features

### 1. Full No-Code Super Admin Control
- **Dynamic Landing Page & Footer:** Institute name, tagline, address, phone, inquiry WhatsApp number, email, and academic session are loaded live from the backend `/api/v1/settings/public` API. Updates in **Settings** immediately reflect on the public Landing Page, Footer, WhatsApp messages, and PDF receipts.
- **Self-Service Account & Security:** Super Admin, Teachers, and Students can update their account profile (Name, Email, Phone) and change their password directly in **Settings**.
- **Full Teacher Management:** Super Admin can add teachers (Sir/Mam), edit details or reset passwords, assign/reassign classes (`5th`–`10th`, strictly 1 teacher per class), or remove teachers cleanly.

### 2. Student Registration & Fees Management
- Public registration form with optional photo upload (sanitized & resized via Pillow), sibling-safe WhatsApp numbers, and Admin/Teacher approval flow (`pending`, `approved`, `rejected`).
- Flexible `monthly` or `full_year` fee plans, payment recording (`cash`, `upi`, `bank`), Defaulters dashboard, and auto-generated printable **Black & Gold Official PDF Fee Receipts** (`reportlab`).

### 3. Study Notes Module
- Teachers upload PDF, image (`JPG/PNG/WEBP`), or document (`DOC/DOCX/PPT/TXT`) notes stored in `backend/uploads/notes` (served via FastAPI `StaticFiles` and RBAC-protected download route).
- Backend enforces that teachers can upload/delete **only for their assigned class(es)**.
- Students get **"My Notes"** in their portal displaying **only their own class's notes** with subject filter, view, and download.
- Optional **"Notify parents on WhatsApp"** trigger during upload.

### 4. Tests & Marks (Online MCQ + Offline Paper)
- **Online MCQ Tests:** Teachers create quizzes with subject, class, duration (minutes), marks per question, and options A–D. Students take tests in **"My Tests"** with a live countdown timer, automatic submission on timeout, and instant backend auto-grading (correct answers are never leaked to the client during attempts).
- **Offline Paper Tests:** Teachers create offline exams and enter student marks + remarks inline.
- **Results, Class Average & Ranks:** Ranked merit list with competition ranking (`#1, #2...`), class average, and highest score. Students get **"My Results"** in their portal.
- **Share Marks on WhatsApp:** One-click button to send marks to parents individually (`wa.me` link) or all at once.

### 5. WhatsApp Cloud API (Meta) & Click-to-Chat Fallback
- **WhatsApp Center** for bulk messaging to **All Parents**, **Class-wise Group**, or **Pending-Fee Parents Only**.
- Editable templates supporting `{student_name}`, `{parent_name}`, `{class}`, `{pending_amount}`, `{paid_amount}`, `{receipt_no}`, `{marks}`, `{total_marks}`, `{rank}`, `{subject}`, `{test_title}`, `{note_title}`, `{coaching_name}`.
- **Message Logs** tracking recipient, template, channel (`cloud_api` / `wa_link`), timestamp, and delivery status (with Meta Webhook endpoint `/api/v1/whatsapp/webhook`).
- **Zero-Crash `.env` Fallback:** Store `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` in `backend/.env`. When keys are empty or omitted, the backend automatically falls back to generating pre-filled `wa.me` links so everything works seamlessly!

### 6. Announcements
- Super Admin can broadcast notices to **All Classes** or a specific class.
- Teachers can post notices **only for their assigned class(es)**.
- Students view institute-wide notices plus their own class notices.

---

## Project Structure

```text
gyandeep-coaching/
├── PLAN.md                     # Architectural plan
├── backend/
│   ├── alembic/                # SQLAlchemy migrations (SQLite & PostgreSQL compatible)
│   ├── app/
│   │   ├── assets/logo.png     # Logo embedded into PDF receipts
│   │   ├── core/               # config, database, security, dependencies, storage
│   │   ├── modules/            # auth, users, students, fees, whatsapp, notes, tests, announcements, dashboard, settings
│   │   ├── main.py
│   │   └── seed.py
│   ├── tests/test_api.py
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── public/                 # logo.png, favicon.png, favicon.ico
    ├── src/
    │   ├── api/                # Axios client (JWT refresh) & endpoint modules
    │   ├── components/         # BrandLogo, ThemeToggle, WhatsAppSendModal, WhatsAppDispatchDrawer, Layouts
    │   ├── context/            # AuthContext, SettingsContext, ThemeContext, ToastContext
    │   ├── pages/
    │   │   ├── public/         # LandingPage, RegisterPage, LoginPage, NotFoundPage
    │   │   ├── admin/          # Dashboard, Students, Fees, StudentFeeDetail, Notes, Tests, TestResults, WhatsAppCenter, Teachers, Settings
    │   │   ├── shared/         # AnnouncementsPage
    │   │   └── student/        # StudentPortal, StudentNotes, StudentTests, TakeTest, StudentResults
    │   └── utils/
    ├── .env.example
    └── package.json
```

---

## Setup & Run Instructions

### 1. Backend Setup (FastAPI + SQLite/PostgreSQL)

```bash
cd backend

# Create & activate virtual environment
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1

# Install dependencies
python -m pip install -r requirements.txt

# Configure environment variables
cp .env.example .env

# Run database migrations & seed sample data
python -m alembic upgrade head
python -m app.seed

# Start FastAPI server (http://localhost:8000)
python -m uvicorn app.main:app --reload --port 8000
```

Interactive API docs: `http://localhost:8000/docs`

### 2. Frontend Setup (React + Vite + Tailwind CSS)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Frontend runs at: `http://localhost:5173`

### 3. Running Automated Tests & Production Build Check

```bash
# Backend API & RBAC test suite
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend production bundle check
cd ../frontend
npm run build
```

---

## Default Seeded Accounts (First Run)

| Role | Login Identifier | Password | Assigned Scope |
|---|---|---|---|
| **Super Admin (Owner)** | `owner@gyandeep.in` | `Admin@123` | All classes (`5th`–`10th`) |
| **Teacher (Sir)** | `sharma@gyandeep.in` | `Teacher@123` | Classes `5th`, `6th`, `7th` |
| **Teacher (Mam)** | `verma@gyandeep.in` | `Teacher@123` | Classes `8th`, `9th`, `10th` |
| **Sample Student** | `GYN-2026-001` | `Student@123` | Class `10th` (Aarav Kumar) |

*(Note: `seed.py` preserves any existing Super Admin account in the database and never overwrites customized Super Admin credentials.)*

---

## How to Add a New Feature Module Later

1. **Backend (`backend/app/modules/<feature>/`)**:
   - Add `models.py`, `schemas.py`, `services.py`, and `router.py`.
   - Use `ensure_class_access` / `get_scoped_classes` from `app.core.dependencies` for class RBAC.
   - Import new models in `backend/app/models.py`, generate an Alembic migration, and register the router in `backend/app/main.py`.
2. **Frontend (`frontend/src/`)**:
   - Add API helpers in `src/api/endpoints.js`, create pages under `src/pages/`, wire routes in `src/App.jsx`, and add sidebar items in `src/components/layout/DashboardLayout.jsx`.
