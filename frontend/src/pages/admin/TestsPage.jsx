import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { testsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatDate } from "../../utils/format";
import {
  ConfirmDialog,
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

const EMPTY_QUESTION = () => ({
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_option: "A",
});

export function TestsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  // Create Test Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [testForm, setTestForm] = useState({
    title: "",
    class_name: availableClasses[0] || "10th",
    subject: "Mathematics",
    test_type: "online_mcq",
    duration_minutes: "20",
    marks_per_question: "2",
    total_marks: "50",
    is_published: true,
    questions: [EMPTY_QUESTION()],
  });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (classFilter) params.class_name = classFilter;
      if (typeFilter) params.test_type = typeFilter;
      const data = await testsApi.list(params);
      setTests(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [classFilter, typeFilter]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const openCreateModal = (type) => {
    setTestForm({
      title: "",
      class_name: availableClasses[0] || "10th",
      subject: "Mathematics",
      test_type: type,
      duration_minutes: "20",
      marks_per_question: "2",
      total_marks: "50",
      is_published: true,
      questions: [EMPTY_QUESTION()],
    });
    setCreateOpen(true);
  };

  const addQuestion = () => {
    setTestForm((prev) => ({
      ...prev,
      questions: [...prev.questions, EMPTY_QUESTION()],
    }));
  };

  const removeQuestion = (idx) => {
    setTestForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx),
    }));
  };

  const updateQuestion = (idx, field, value) => {
    setTestForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => (i === idx ? { ...q, [field]: value } : q)),
    }));
  };

  const handleCreateTest = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isOnline = testForm.test_type === "online_mcq";
      const payload = {
        title: testForm.title.trim(),
        class_name: testForm.class_name,
        subject: testForm.subject.trim(),
        test_type: testForm.test_type,
        duration_minutes: isOnline ? Number(testForm.duration_minutes) : null,
        marks_per_question: isOnline ? Number(testForm.marks_per_question) : 1,
        total_marks: isOnline
          ? Number(testForm.marks_per_question) * testForm.questions.length
          : Number(testForm.total_marks),
        is_published: testForm.is_published,
        questions: isOnline ? testForm.questions : [],
      };
      await testsApi.create(payload);
      showToast(
        isOnline ? "Online MCQ test created!" : "Offline paper test created!",
        "success"
      );
      setCreateOpen(false);
      loadTests();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (test) => {
    try {
      await testsApi.update(test.id, { is_published: !test.is_published });
      showToast(
        test.is_published ? "Test hidden from students." : "Test published to students!",
        "success"
      );
      loadTests();
    } catch (err) {
      showToast(extractApiError(err), "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await testsApi.remove(deleteTarget.id);
      showToast("Test deleted.", "info");
      setDeleteTarget(null);
      loadTests();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };
const handleCopyTestLink = async (test) => {
    const link = `${window.location.origin}/tests/${test.id}/attempt`;
    try {
      await navigator.clipboard.writeText(link);
      showToast("Test link copied!", "success");
    } catch {
      showToast(link, "info");
    }
  };

  const handleSendWhatsAppTestLink = (test) => {
    const link = `${window.location.origin}/tests/${test.id}/attempt`;
    const msg = `📢 *Online Mock Test*\nTest: ${test.title} (Class ${test.class_name})\nSubject: ${test.subject} | Duration: ${test.duration_minutes} mins\n\n👉 Click link to start test:\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };
  const calculatedTotal =
    testForm.test_type === "online_mcq"
      ? (Number(testForm.marks_per_question || 0) * testForm.questions.length).toFixed(1)
      : testForm.total_marks;

  return (
    <DashboardLayout
      title="Tests & Marks"
      subtitle="Create timed Online MCQ quizzes with auto-grading or Offline Paper tests with manual marks entry"
    >
      <div className="space-y-5">
        <div className="gyan-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-lg">
            <select
              className="gyan-input text-sm"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">All Allowed Classes</option>
              {availableClasses.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>

            <select
              className="gyan-input text-sm"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Test Types</option>
              <option value="online_mcq">Online MCQ</option>
              <option value="offline_paper">Offline Paper</option>
            </select>
          </div>

          {availableClasses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openCreateModal("online_mcq")}
                className="gyan-btn-gold text-xs"
              >
                <Plus className="h-4 w-4" />
                Create Online MCQ Test
              </button>
              <button
                type="button"
                onClick={() => openCreateModal("offline_paper")}
                className="gyan-btn-outline text-xs"
              >
                <Plus className="h-4 w-4 text-gold-500" />
                Create Offline Paper Test
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading tests..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadTests} />
        ) : tests.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No tests created yet"
            description="Create an Online MCQ test or Offline Paper test for your class."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {tests.map((t) => (
              <div
                key={t.id}
                className="gyan-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-gold-500/45 transition"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base">{t.title}</h3>
                    <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
                      Class {t.class_name}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        t.test_type === "online_mcq"
                          ? "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30"
                          : "bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30"
                      }`}
                    >
                      {t.test_type === "online_mcq" ? "Online MCQ" : "Offline Paper"}
                    </span>
                    {!t.is_published && (
                      <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-zinc-500/15 text-zinc-500 border border-zinc-500/30">
                        Hidden Draft
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 text-xs text-zinc-600 dark:text-stone-400 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Subject: <strong>{t.subject}</strong></span>
                    <span>Total Marks: <strong>{t.total_marks}</strong></span>
                    {t.test_type === "online_mcq" && (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-gold-500" />
                          {t.duration_minutes} mins
                        </span>
                        <span>{t.question_count} MCQs</span>
                      </>
                    )}
                    <span>Graded: <strong>{t.attempted_count}</strong></span>
                    {t.class_average !== null && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Avg: {t.class_average} / {t.total_marks}
                      </span>
                    )}
                    <span>• {formatDate(t.created_at)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/tests/${t.id}/results`}
                    className="gyan-btn-gold text-xs py-2 px-3.5"
                  >
                    <Award className="h-3.5 w-3.5" />
                    {t.test_type === "offline_paper"
                      ? "Enter Marks & Results"
                      : "Results & WhatsApp"}
                  </Link>
                  {t.test_type === "online_mcq" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSendWhatsAppTestLink(t)}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold py-2 px-3 inline-flex items-center gap-1.5 transition"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Test Link
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyTestLink(t)}
                        className="gyan-btn-outline text-xs py-2 px-3"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleTogglePublish(t)}
                    className="gyan-btn-outline text-xs py-2 px-3"
                    title={t.is_published ? "Unpublish" : "Publish"}
                  >
                    {t.is_published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5 text-emerald-500" />
                        Publish
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(t)}
                    className="rounded-xl border border-red-500/30 p-2 text-red-500 hover:bg-red-500/10 transition"
                    title="Delete Test"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Online MCQ / Offline Paper Test Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={
          testForm.test_type === "online_mcq"
            ? "Create Online MCQ Test"
            : "Create Offline Paper Test"
        }
        subtitle={`Total Marks: ${calculatedTotal}`}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateTest} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Test Title *</label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="e.g., Chapter 4 Quadratic Equations Test"
                className="gyan-input text-sm"
                value={testForm.title}
                onChange={(e) => setTestForm({ ...testForm, title: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Class *</label>
              <select
                className="gyan-input text-sm"
                value={testForm.class_name}
                onChange={(e) => setTestForm({ ...testForm, class_name: e.target.value })}
              >
                {availableClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subject *</label>
              <input
                type="text"
                required
                className="gyan-input text-sm"
                value={testForm.subject}
                onChange={(e) => setTestForm({ ...testForm, subject: e.target.value })}
              />
            </div>

            {testForm.test_type === "online_mcq" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Duration (Minutes) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="240"
                    required
                    className="gyan-input text-sm"
                    value={testForm.duration_minutes}
                    onChange={(e) =>
                      setTestForm({ ...testForm, duration_minutes: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Marks Per Question *
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="100"
                    required
                    className="gyan-input text-sm"
                    value={testForm.marks_per_question}
                    onChange={(e) =>
                      setTestForm({ ...testForm, marks_per_question: e.target.value })
                    }
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold mb-1">Total Marks *</label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  required
                  className="gyan-input text-sm"
                  value={testForm.total_marks}
                  onChange={(e) =>
                    setTestForm({ ...testForm, total_marks: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={testForm.is_published}
              onChange={(e) =>
                setTestForm({ ...testForm, is_published: e.target.checked })
              }
              className="rounded border-gold-500"
            />
            <span>Publish immediately so students can view it in their portal</span>
          </label>

          {/* MCQ Question Builder */}
          {testForm.test_type === "online_mcq" && (
            <div className="space-y-4 pt-3 border-t border-gold-500/20">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">
                  MCQ Questions ({testForm.questions.length})
                </h3>
                <button
                  type="button"
                  onClick={addQuestion}
                  className="gyan-btn-outline text-xs py-1.5 px-3"
                >
                  <Plus className="h-3.5 w-3.5 text-gold-500" />
                  Add Question
                </button>
              </div>

              <div className="space-y-4">
                {testForm.questions.map((q, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-gold-500/25 bg-ivory-100/50 dark:bg-obsidian-800/60 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gold-600 dark:text-gold-400">
                        Question {idx + 1}
                      </span>
                      {testForm.questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeQuestion(idx)}
                          className="text-xs text-red-500 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      required
                      placeholder="Enter question statement..."
                      className="gyan-input text-sm"
                      value={q.question_text}
                      onChange={(e) =>
                        updateQuestion(idx, "question_text", e.target.value)
                      }
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {["A", "B", "C", "D"].map((opt) => {
                        const field = `option_${opt.toLowerCase()}`;
                        return (
                          <div key={opt} className="flex items-center gap-2">
                            <span className="text-xs font-bold w-5 text-gold-600 dark:text-gold-400">
                              {opt}.
                            </span>
                            <input
                              type="text"
                              required
                              placeholder={`Option ${opt}`}
                              className="gyan-input text-xs py-2"
                              value={q[field]}
                              onChange={(e) =>
                                updateQuestion(idx, field, e.target.value)
                              }
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold">Correct Answer:</span>
                      <div className="flex gap-2">
                        {["A", "B", "C", "D"].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              updateQuestion(idx, "correct_option", opt)
                            }
                            className={`rounded-lg px-3 py-1 text-xs font-bold border transition inline-flex items-center gap-1 ${
                              q.correct_option === opt
                                ? "border-emerald-500 bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"
                                : "border-gold-500/20"
                            }`}
                          >
                            {q.correct_option === opt && (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gyan-btn-gold text-sm">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Test
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        danger
        title="Delete Test?"
        message={`Delete "${deleteTarget?.title}" and all student scores for this test?`}
        confirmLabel="Delete Test"
      />
    </DashboardLayout>
  );
}
