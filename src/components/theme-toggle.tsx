"use client";
import { useState } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

/** Seçim çerezde tutulur; sunucu ilk HTML'i doğru temayla üretir, renk sıçraması olmaz. */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);
  const other: Theme = theme === "koyu" ? "acik" : "koyu";
  const label = other === "koyu" ? "Koyu temaya geç" : "Açık temaya geç";
  return (
    <button type="button" className="icon" aria-label={label} title={label} onClick={() => {
      document.cookie = `${THEME_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.dataset.theme = other;
      setTheme(other);
    }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {other === "koyu" ? <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>}
      </svg>
    </button>
  );
}
