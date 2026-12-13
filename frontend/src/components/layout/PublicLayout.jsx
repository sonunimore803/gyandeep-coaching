import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Download, Menu, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { usePublicSettings } from "../../context/SettingsContext";
import { BrandLogo } from "../common/BrandLogo";
import { ThemeToggle } from "../common/ThemeToggle";

export function PublicLayout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const { user } = useAuth();
  const { publicSettings } = usePublicSettings();
  const location = useLocation();

  const dashboardHome = user?.role === "student" ? "/portal" : "/dashboard";
  const coachingName = publicSettings?.coaching_name || "Gyandeep Coaching Classes";

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === "accepted") {
        setInstallPrompt(null);
        setIsInstalled(true);
      }
    } else {
      alert(
        "ऐप इंस्टॉल करने के लिए अपने ब्राउज़र के ऊपर दाईं तरफ़ तीन डॉट्स (⋮) या Share बटन पर क्लिक करें और 'Install App' या 'Add to Home Screen' चुनें।"
      );
    }
  };

  const navLinks = [
    { label: "Home", to: "/" },
    { label: "Classes (5th–10th)", to: "/#classes" },
    { label: "Admission Register", to: "/register" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-gold-500/20 bg-ivory-50/90 dark:bg-obsidian-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 py-3 flex items-center justify-between gap-4">
          <BrandLogo
            size="md"
            showText
            brandName={coachingName}
            subLabel={publicSettings?.academic_year ? `Session ${publicSettings.academic_year}` : "Coaching Classes"}
          />

          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-semibold transition hover:text-gold-500 ${
                  location.pathname === item.to
                    ? "text-gold-600 dark:text-gold-400"
                    : "text-zinc-700 dark:text-stone-300"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <ThemeToggle />
            <Link to="/register" className="gyan-btn-outline text-sm py-2">
              Register Now
            </Link>
            {user ? (
              <Link to={dashboardHome} className="gyan-btn-gold text-sm py-2">
                Open Portal
              </Link>
            ) : (
              <Link to="/login" className="gyan-btn-gold text-sm py-2">
                Login
              </Link>
            )}
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="gyan-btn-outline text-sm py-2 inline-flex items-center gap-1.5 border-gold-500/50 text-gold-600 dark:text-gold-400 hover:bg-gold-500/10"
              >
                <Download className="h-4 w-4" />
                Install App
              </button>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="rounded-xl border border-gold-500/40 px-2.5 py-1.5 text-xs font-semibold text-gold-600 dark:text-gold-400 inline-flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5" />
                App
              </button>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="rounded-xl border border-gold-500/25 p-2"
              aria-label="Toggle Menu"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-gold-500/20 bg-ivory-50 dark:bg-obsidian-950 px-4 py-4 space-y-3">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="block py-2 text-sm font-semibold text-zinc-800 dark:text-stone-200"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 flex flex-col gap-2">
              <Link
                to="/register"
                onClick={() => setMenuOpen(false)}
                className="gyan-btn-outline text-sm w-full"
              >
                Student Registration
              </Link>
              <Link
                to={user ? dashboardHome : "/login"}
                onClick={() => setMenuOpen(false)}
                className="gyan-btn-gold text-sm w-full"
              >
                {user ? "Open Portal" : "Login"}
              </Link>
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handleInstallClick();
                  }}
                  className="gyan-btn-outline text-sm w-full inline-flex items-center justify-center gap-2 border-gold-500/50 text-gold-600 dark:text-gold-400"
                >
                  <Download className="h-4 w-4" />
                  Install App
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-gold-500/20 bg-obsidian-950 text-stone-300 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <BrandLogo
              size="lg"
              showText
              showHindi
              brandName={coachingName}
              subLabel={`Session ${publicSettings?.academic_year || "2026-27"}`}
            />
            <p className="text-xs text-stone-400 leading-relaxed max-w-sm">
              {publicSettings?.tagline ||
                "Building strong academic foundations for Class 5th to 10th students with dedicated teachers, transparent fees, and parent communication."}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-gold-400 mb-3">
              Quick Links
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/" className="hover:text-gold-300 transition">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-gold-300 transition">
                  Student Admission Form
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-gold-300 transition">
                  Admin / Teacher / Student Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-gold-400 mb-3">
              Contact Office
            </h4>
            {publicSettings?.address && (
              <p className="text-sm text-stone-300">{publicSettings.address}</p>
            )}
            {publicSettings?.phone && (
              <p className="text-sm text-stone-400 mt-1.5">
                Phone: {publicSettings.phone}
              </p>
            )}
            {publicSettings?.email && (
              <p className="text-sm text-stone-400 mt-1">
                Email: {publicSettings.email}
              </p>
            )}
          </div>
        </div>
        <div className="border-t border-gold-500/15 py-4 px-4 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} {coachingName} • ज्ञानदीप कोचिंग क्लासेस. All rights reserved.
        </div>
      </footer>
    </div>
  );
}