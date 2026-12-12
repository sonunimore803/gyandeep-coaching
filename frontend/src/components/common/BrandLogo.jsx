import { Link } from "react-router-dom";

export function BrandLogo({
  size = "md",
  showText = true,
  showHindi = false,
  to = "/",
  brandName = "GYANDEEP",
  subLabel = "Coaching Classes",
}) {
  const sizes = {
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-16 w-16",
    xl: "h-24 w-24",
  };

  const content = (
    <div className="inline-flex items-center gap-3 group">
      <div
        className={`${sizes[size] || sizes.md} shrink-0 rounded-full ring-1 ring-gold-500/50 shadow-gold overflow-hidden bg-obsidian-950 transition-transform duration-200 group-hover:scale-[1.03]`}
      >
        <img
          src="/logo.png"
          alt="Gyandeep Coaching Classes Logo"
          className="h-full w-full object-cover"
        />
      </div>
      {showText && (
        <div className="leading-tight">
          <div className="font-display font-bold tracking-wide text-gold-600 dark:text-gold-400 text-base sm:text-lg">
            {brandName}
          </div>
          {subLabel && (
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600 dark:text-stone-400">
              {subLabel}
            </div>
          )}
          {showHindi && (
            <div className="text-xs text-gold-700 dark:text-gold-300/90 font-medium mt-0.5">
              ज्ञानदीप कोचिंग क्लासेस
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (!to) return content;
  return <Link to={to}>{content}</Link>;
}
