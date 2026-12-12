import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { usePublicSettings } from "../../context/SettingsContext";
import { PublicLayout } from "../../components/layout/PublicLayout";

const CLASS_CARDS = [
  {
    cls: "5th",
    title: "Class 5th • Foundation",
    hindi: "कक्षा 5 • बुनियादी मजबूत नींव",
    subjects: "Maths, Science, English, Hindi & Mental Ability",
  },
  {
    cls: "6th",
    title: "Class 6th • Concept Builder",
    hindi: "कक्षा 6 • अवधारणा निर्माण",
    subjects: "NCERT Maths, Science, English Grammar & Social Studies",
  },
  {
    cls: "7th",
    title: "Class 7th • Analytical Edge",
    hindi: "कक्षा 7 • तार्किक और विषय दक्षता",
    subjects: "Core Science, Algebra Basics, English & Hindi",
  },
  {
    cls: "8th",
    title: "Class 8th • Pre-Board Prep",
    hindi: "कक्षा 8 • उच्च विद्यालय तैयारी",
    subjects: "Advanced Maths, Physics/Chem/Bio Intro & Writing Skills",
  },
  {
    cls: "9th",
    title: "Class 9th • Board Base",
    hindi: "कक्षा 9 • बोर्ड परीक्षा आधार",
    subjects: "Complete NCERT + Reference Maths, Science & Test Series",
  },
  {
    cls: "10th",
    title: "Class 10th • Board Mastery",
    hindi: "कक्षा 10 • बोर्ड परीक्षा श्रेष्ठता",
    subjects: "Intensive Board Syllabus, Weekly Mock Tests & Doubt Clinics",
  },
];

export function LandingPage() {
  const { publicSettings: info } = usePublicSettings();
  const waDigits = (info.whatsapp_number || "").replace(/\D/g, "");

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-gold-500/20 bg-obsidian-950 text-ivory-50">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_center,rgba(212,175,55,0.18),transparent_60%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 relative z-10">
          <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
            <div className="h-28 w-28 sm:h-36 sm:w-36 rounded-full ring-2 ring-gold-400/70 shadow-gold overflow-hidden bg-obsidian-950 mb-7">
              <img
                src="/logo.png"
                alt={`${info.coaching_name} Emblem`}
                className="h-full w-full object-cover"
              />
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-gold-500/35 bg-gold-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 mb-5">
              <Sparkles className="h-3.5 w-3.5" />
              Admissions Open • Session {info.academic_year}
            </span>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-gold-200 via-gold-400 to-gold-200">
              {info.coaching_name}
            </h1>
            <p className="mt-2 text-lg sm:text-2xl font-semibold text-gold-300/90">
              {info.tagline}
            </p>

            <p className="mt-5 text-sm sm:text-lg text-stone-300 leading-relaxed max-w-2xl">
              Nurturing disciplined learners from <strong className="text-gold-300">Class 5th to 10th</strong> with dedicated class mentors, digital study notes, online &amp; offline test series, and transparent parent updates.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4 w-full sm:w-auto">
              <Link to="/register" className="gyan-btn-gold px-7 py-3.5 text-base w-full sm:w-auto">
                Register Student • प्रवेश पंजीकरण
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-gold-500/40 bg-white/5 px-7 py-3.5 text-base font-semibold text-gold-200 hover:bg-gold-500/15 transition w-full sm:w-auto"
              >
                Portal Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* About / Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-gold-600 dark:text-gold-400">
            Why Parents Trust {info.coaching_name}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-stone-400">
            Personal attention for every child with structured class ownership and digital transparency.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ShieldCheck,
              title: "One Class, One Mentor",
              desc: "Every batch from 5th to 10th is personally guided and managed by one dedicated subject-expert teacher.",
            },
            {
              icon: FileText,
              title: "Notes & PDF Fee Receipts",
              desc: "Class-wise PDF study notes, online MCQ tests, and instant official printable fee receipts.",
            },
            {
              icon: MessageCircle,
              title: "WhatsApp Parent Updates",
              desc: "Instant communication with parents for fee confirmations, reminders, notes alerts, and test marks.",
            },
            {
              icon: Award,
              title: "Hindi & English Friendly",
              desc: "Bilingual classroom explanations and student portal designed for effortless parent understanding.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="gyan-card p-6 hover:border-gold-500/50 transition">
                <div className="h-11 w-11 rounded-xl bg-gold-500/15 border border-gold-500/30 flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5 text-gold-600 dark:text-gold-400" />
                </div>
                <h3 className="font-bold text-base mb-1.5">{feat.title}</h3>
                <p className="text-sm text-zinc-600 dark:text-stone-400 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Classes 5th to 10th */}
      <section id="classes" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-gold-600 dark:text-gold-400">
              Academic Batches
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Classes 5th to 10th
            </h2>
          </div>
          <Link to="/register" className="gyan-btn-gold text-sm self-start sm:self-auto">
            Apply for Admission
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {CLASS_CARDS.map((card) => (
            <div
              key={card.cls}
              className="gyan-card p-6 flex flex-col justify-between hover:border-gold-500/60 transition"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-gold-500/15 border border-gold-500/30 px-3 py-1 text-xs font-bold text-gold-700 dark:text-gold-300">
                    <GraduationCap className="h-3.5 w-3.5" />
                    Class {card.cls}
                  </span>
                  <BookOpen className="h-4 w-4 text-gold-500/70" />
                </div>
                <h3 className="text-lg font-bold">{card.title}</h3>
                <p className="text-xs font-semibold text-gold-600 dark:text-gold-400 mt-0.5">
                  {card.hindi}
                </p>
                <p className="text-sm text-zinc-600 dark:text-stone-400 mt-3 leading-relaxed">
                  {card.subjects}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-gold-500/15 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Seats Available
                </span>
                <Link
                  to={`/register?class=${card.cls}`}
                  className="text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline inline-flex items-center gap-1"
                >
                  Register <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contact Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="gyan-card p-8 sm:p-10 bg-gradient-to-br from-obsidian-950 to-obsidian-900 text-ivory-50 border-gold-500/35">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-gold-400">
                Visit or Connect
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-gold-300 mt-1">
                Admissions & Counseling Desk
              </h2>
              <p className="text-sm text-stone-300 mt-2 max-w-lg leading-relaxed">
                Have questions about batch timings, fee plans (monthly or full-year), or syllabus? Reach out directly or submit the online admission form in 2 minutes.
              </p>

              <div className="mt-6 space-y-3 text-sm text-stone-300">
                {info.address && (
                  <div className="flex items-start gap-3">
                    <MapPin className="h-4 w-4 text-gold-400 mt-1 shrink-0" />
                    <span>{info.address}</span>
                  </div>
                )}
                {info.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 text-gold-400 shrink-0" />
                    <span>{info.phone}</span>
                  </div>
                )}
                {info.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-4 w-4 text-gold-400 shrink-0" />
                    <span>{info.email}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end justify-center">
              <Link to="/register" className="gyan-btn-gold px-6 py-3.5 text-sm w-full sm:w-auto lg:w-72">
                Fill Online Registration Form
                <ArrowRight className="h-4 w-4" />
              </Link>
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                    `Namaste! I would like to inquire about admission at ${info.coaching_name}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-3.5 text-sm transition w-full sm:w-auto lg:w-72"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chat on WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
