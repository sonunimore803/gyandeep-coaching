import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SettingsProvider } from "./context/SettingsContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { LoadingState } from "./components/common/UIPrimitives";
import { LandingPage } from "./pages/public/LandingPage";
import { RegisterPage } from "./pages/public/RegisterPage";
import { LoginPage } from "./pages/public/LoginPage";
import { NotFoundPage } from "./pages/public/NotFoundPage";
import { DashboardPage } from "./pages/admin/DashboardPage";
import { StudentsPage } from "./pages/admin/StudentsPage";
import { FeesPage } from "./pages/admin/FeesPage";
import { StudentFeeDetailPage } from "./pages/admin/StudentFeeDetailPage";
import { TeachersPage } from "./pages/admin/TeachersPage";
import { SettingsPage } from "./pages/admin/SettingsPage";
import { NotesPage } from "./pages/admin/NotesPage";
import { TestsPage } from "./pages/admin/TestsPage";
import { TestResultsPage } from "./pages/admin/TestResultsPage";
import { WhatsAppCenterPage } from "./pages/admin/WhatsAppCenterPage";
import { StaffDoubtsPage } from "./pages/admin/StaffDoubtsPage";
import { AnnouncementsPage } from "./pages/shared/AnnouncementsPage";
import { StudentPortalPage } from "./pages/student/StudentPortalPage";
import { StudentNotesPage } from "./pages/student/StudentNotesPage";
import { StudentTestsPage } from "./pages/student/StudentTestsPage";
import { TakeTestPage } from "./pages/student/TakeTestPage";
import { StudentResultsPage } from "./pages/student/StudentResultsPage";
import { StudentDoubtsPage } from "./pages/student/StudentDoubtsPage";

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState label="Restoring session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === "student" ? "/portal" : "/dashboard"} replace />;
  }

  return children;
}

function GuestOrRedirectRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState label="Opening your dashboard..." />
      </div>
    );
  }

  if (user) {
    return <Navigate to={user.role === "student" ? "/portal" : "/dashboard"} replace />;
  }

  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SettingsProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Routes (Auto-redirect to dashboard if already logged in) */}
                <Route
                  path="/"
                  element={
                    <GuestOrRedirectRoute>
                      <LandingPage />
                    </GuestOrRedirectRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <GuestOrRedirectRoute>
                      <RegisterPage />
                    </GuestOrRedirectRoute>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <GuestOrRedirectRoute>
                      <LoginPage />
                    </GuestOrRedirectRoute>
                  }
                />

                {/* Staff (Super Admin & Teacher) Routes */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/students"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <StudentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/fees"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <FeesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/fees/student/:id"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <StudentFeeDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notes"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <NotesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tests"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <TestsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tests/:id/results"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <TestResultsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/whatsapp"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <WhatsAppCenterPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/doubts"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher"]}>
                      <StaffDoubtsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Super Admin Only Route */}
                <Route
                  path="/teachers"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <TeachersPage />
                    </ProtectedRoute>
                  }
                />

                {/* Student / Parent Routes */}
                <Route
                  path="/portal"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <StudentPortalPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-notes"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <StudentNotesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-tests"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <StudentTestsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/tests/:id/attempt"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <TakeTestPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-results"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <StudentResultsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-doubts"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <StudentDoubtsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Shared Authenticated Routes */}
                <Route
                  path="/announcements"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher", "student"]}>
                      <AnnouncementsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin", "teacher", "student"]}>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                {/* 404 Fallback */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </SettingsProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}