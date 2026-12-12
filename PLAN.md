# Gyandeep Coaching Classes — Architecture & Phased Plan

> **Phase 1 (Implemented Now):** Core Foundation, Role-Based Auth & Teacher Class Assignment (`5th`–`10th`), Student Registration & Approval, Fees Management (Monthly/Full-Year plans, Payments, Defaulters, Printable PDF Receipts), Dashboard Analytics, and WhatsApp Click-to-Chat (`wa.me`) Links & Templates.
>
> **Phase 2 (Planned Next):** Meta WhatsApp Business Cloud API Bulk Messaging & Message Logs, Class-wise Notes Upload & Download, Online MCQ Tests with Countdown Timer + Auto-Submit + Auto-Grading, Offline Paper Marks & Leaderboards, Announcements.

---

## 1. User Roles & Access Control (Backend-Enforced)

1. **Super Admin (`super_admin`)**: Full system access across all classes (`5th`–`10th`), creates & manages Teacher accounts, assigns classes (strictly 1 teacher per class), manages coaching settings, views full analytics.
2. **Teacher / Admin (`teacher`)**: Multiple teachers supported, but **each class (`5th` to `10th`) is assigned to at most ONE teacher** (enforced by a `UNIQUE(class_name)` database constraint on `teacher_class_assignments`). Every teacher endpoint filters and authorizes strictly by the teacher's assigned classes—returning `403 Forbidden` if a teacher attempts to view, approve, edit, or collect fees for a student in another class.
3. **Student / Parent (`student`)**: Logs in with Registration No / Email / Parent WhatsApp + password (permitted only once approved and active). Views their own profile, assigned class teacher, fee summary, payment history, and downloads their own PDF fee receipts.

---

## 2. Database Schema

### Phase 1 Tables (Active)
- `users` (`id`, `full_name`, `email`, `phone`, `password_hash`, `role`, `title_prefix`, `is_active`, `created_at`, `updated_at`)
- `refresh_tokens` (`id`, `user_id`, `token_hash`, `expires_at`, `revoked`, `created_at`)
- `teacher_class_assignments` (`id`, `class_name` UNIQUE, `teacher_id`, `assigned_by`, `assigned_at`)
- `students` (`id`, `user_id`, `registration_no` UNIQUE, `student_name`, `class_name`, `school_name`, `parent_name`, `parent_whatsapp`, `address`, `photo_url`, `approval_status`, `rejection_reason`, `approved_by`, `approved_at`, `is_active`, `created_at`, `updated_at`)
- `student_fee_plans` (`id`, `student_id` UNIQUE, `academic_year`, `fee_type`, `monthly_amount`, `duration_months`, `base_fees`, `discount_amount`, `total_fees`, `notes`, `updated_by`, `created_at`, `updated_at`)
- `fee_payments` (`id`, `receipt_number` UNIQUE, `student_id`, `fee_plan_id`, `amount_paid`, `payment_date`, `payment_mode`, `reference_no`, `note`, `recorded_by`, `created_at`)
- `whatsapp_templates` (`id`, `key` UNIQUE, `title`, `category`, `body`, `meta_template_name`, `is_active`, `updated_at`)
- `coaching_settings` (`id`, `coaching_name`, `tagline`, `phone`, `whatsapp_number`, `email`, `address`, `academic_year`, `updated_at`)

### Phase 2 Tables (Planned)
- `whatsapp_logs` (`id`, `student_id`, `recipient_phone`, `template_key`, `message_body`, `channel`, `meta_message_id`, `status`, `error_message`, `sent_by`, `created_at`)
- `notes` (`id`, `title`, `description`, `class_name`, `subject`, `file_url`, `file_type`, `file_size`, `uploaded_by`, `created_at`)
- `tests` (`id`, `title`, `class_name`, `subject`, `test_type`, `duration_minutes`, `marks_per_question`, `total_marks`, `scheduled_at`, `is_published`, `created_by`, `created_at`)
- `test_questions` (`id`, `test_id`, `question_text`, `option_a`, `option_b`, `option_c`, `option_d`, `correct_option`, `order_index`)
- `test_attempts` (`id`, `test_id`, `student_id`, `started_at`, `submitted_at`, `answers_json`, `marks_obtained`, `status`)
- `announcements` (`id`, `title`, `body`, `target_class`, `created_by`, `created_at`)

---

## 3. API Routes

### Phase 1 Routes (Active under `/api/v1`)
- **Auth:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`
- **Teachers:** `GET /teachers`, `POST /teachers`, `PATCH /teachers/{id}`, `GET /teachers/class-map`, `PUT /teachers/class-map`
- **Students:** `POST /students/register` (public), `GET /students/me`, `GET /students`, `POST /students`, `GET /students/{id}`, `PATCH /students/{id}`, `PATCH /students/{id}/approval`, `PATCH /students/{id}/status`
- **Fees:** `GET /fees/students`, `GET /fees/defaulters`, `GET /fees/me`, `GET /fees/student/{student_id}`, `PUT /fees/student/{student_id}/plan`, `POST /fees/student/{student_id}/payments`, `GET /fees/payments/{payment_id}/receipt`
- **WhatsApp:** `GET /whatsapp/templates`, `PUT /whatsapp/templates/{key}`, `POST /whatsapp/generate-link`
- **Dashboard:** `GET /dashboard/summary`
- **Settings:** `GET /settings/public`, `PUT /settings`

### Phase 2 Routes (Planned)
- **WhatsApp Cloud API:** `POST /whatsapp/send-bulk`, `GET /whatsapp/logs`, `POST /whatsapp/webhook`
- **Notes:** `GET/POST/DELETE /notes`, `GET /notes/{id}/download`
- **Tests & Marks:** `GET/POST/PATCH /tests`, `POST /tests/{id}/attempt`, `POST /tests/{id}/submit`, `POST /tests/{id}/offline-marks`, `GET /tests/{id}/results`
- **Announcements:** `GET/POST/DELETE /announcements`

---

## 4. Page List

### Phase 1 Pages (Active)
- `/` — Public Landing Page
- `/register` — Public Student Registration
- `/login` — Unified Admin/Teacher & Student/Parent Login
- `/dashboard` — Admin / Teacher Dashboard (KPI cards & charts)
- `/students` — Students List, Approvals, Add/Edit, Deactivate & WhatsApp Link
- `/fees` — Fees Ledger & Defaulters Dashboard
- `/fees/student/:id` — Individual Student Fee Plan, Payment History & PDF Receipts
- `/teachers` — Teacher Accounts & Single-Teacher Class Assignment (Super Admin only)
- `/portal` — Student / Parent Portal (Profile & Fee Status + PDF Receipt Downloads)
- `/settings` — WhatsApp Message Templates, Coaching Profile & Security
- `*` — Branded 404 Page

### Phase 2 Pages (Planned)
- `/notes`, `/tests`, `/tests/:id/attempt`, `/marks`, `/whatsapp`, `/announcements`
