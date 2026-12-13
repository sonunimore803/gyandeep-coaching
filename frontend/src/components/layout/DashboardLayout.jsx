import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  ClipboardCheck,
  Download,
  GraduationCap,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { usePublicSettings } from "../../context/SettingsContext";
import { useToast } from "../../context/ToastContext";
import { usePwaInstall } from "../../hooks/usePwaInstall";
import { BrandLogo } from "../common/BrandLogo";
import { ThemeToggle } from "../common/ThemeToggle";

export function DashboardLayout({ children, title, subtitle }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const { publicSettings } = usePublicSettings();
  const { showToast } = useToast();
  const { isInstalled, promptInstall } = usePwaInstall();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleInstallClick = async () => {
    const prompted = await promptInstall();
    if (!prompted) {
      showToast(
        "To install Gyandeep App, open your browser menu (⋮ or Share) and select 'Install App' or 'Add to Home Screen'.",
        "info",
        6000
      );
    }
  };

  const navItems =
    user?.role === "student"
      ? [
          { label: "My Portal & Performance", to: "/portal", icon: GraduationCap },
          { label: "My Notes", to: "/my-notes", icon: BookOpen },
          { label: "My Tests", to: "/my-tests", icon: ClipboardCheck },
          { label: "My Results", to: "/my-results", icon: Award },
          { label: "Ask Doubts / Q&A", to: "/my-doubts", icon: HelpCircle },
          { label: "Announcements", to: "/announcements", icon: Megaphone },
          { label: "Account & Security", to: "/settings", icon: Settings },
        ]
      : [
          { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
          { label: "Students", to: "/students", icon: Users },
          { label: "Fees & Defaulters", to: "/fees", icon: IndianRupee },
          { label: "Study Notes", to: "/notes", icon: BookOpen },
          { label: "Tests & Marks", to: "/tests", icon: ClipboardCheck },
          { label: "Student Doubts", to: "/doubts", icon: HelpCircle },
          { label: "WhatsApp Center", to: "/whatsapp", icon: MessageCircle },
          { label: "Announcements", to: "/announcements", icon: Megaphone },
          ...(user?.role === "super_admin"
            ? [{ label: "Teachers & Classes", to: "/teachers", icon: UserCheck }]
            : []),
          { label: "Settings & Profile", to: "/settings", icon: Settings },
        ];

  const roleBadge =
    user?.role === "super_admin"
      ? "Super Admin (Owner)"
      : user?.role === "teacher"
      ? `Teacher • ${
          user.assigned_classes?.length
            ? `Class ${user.assigned_classes.join(", ")}`
            : "No Class Assigned"
        }`
      : `Student • Class ${user?.class_name || ""}`;

  const SidebarContent = (
    <div className="flex flex-col h-full bg-obsidian-950 text-stone-200 border-r border-gold-500/20">
      <div className="p-5 border-b border-gold-500/15">
        <BrandLogo
          size="md"
          showText
          to="/"
          brandName={publicSettings?.coaching_name || "GYANDEEP"}
          subLabel={`Session ${publicSettings?.academic_year || "2026-27"}`}
        />
      </div>

      <div className="px-4 py-4 border-b border-gold-500/15">
        <div className="rounded-xl bg-obsidian-900 border border-gold-500/20 p-3">
          <div className="text-sm font-bold text-ivory-50 truncate">
            {user?.full_name}
            {user?.title_prefix ? ` (${user.title_prefix})` : ""}
          </div>
          <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-gold-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{roleBadge}</span>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? "bg-gradient-to-r from-gold-500/20 to-gold-500/5 text-gold-300 border border-gold-500/35"
                    : "text-stone-400 hover:text-stone-100 hover:bg-white/5"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gold-500/15 space-y-2">
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-gold-500/30 bg-gold-500/10 px-3.5 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/20 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Install App
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/20 transition"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-4 right-4 text-stone-300 hover:text-white p-1"
              aria-label="Close Sidebar"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-gold-500/20 bg-ivory-50/90 dark:bg-obsidian-950/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-xl border border-gold-500/25 p-2"
              aria-label="Open Navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-zinc-600 dark:text-stone-400 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
