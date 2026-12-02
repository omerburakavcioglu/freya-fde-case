import { cookies } from "next/headers";
import { logout } from "@/app/actions";
import { THEME_COOKIE, themeOf } from "@/lib/theme";
import { AutoRefresh } from "./auto-refresh";
import { Brand } from "./states";
import { ThemeToggle } from "./theme-toggle";

export async function TopBar({ who }: { who: string }) {
  return (
    <header className="topbar">
      <Brand />
      <div className="tools">
        <span className="who">{who}</span>
        <ThemeToggle initial={themeOf((await cookies()).get(THEME_COOKIE)?.value)} />
        <form action={logout}>
          <button className="icon" aria-label="Çıkış yap" title="Çıkış yap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></svg>
          </button>
        </form>
      </div>
      <AutoRefresh />
    </header>
  );
}
