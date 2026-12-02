"use client";
import { useActionState } from "react";
import { login } from "@/app/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="stack">
      <label>
        Erişim kodu
        <input name="kod" type="password" autoComplete="off" required autoFocus aria-describedby={state ? "hata" : undefined} />
      </label>
      {state && !state.ok && <p id="hata" role="alert" className="note bad">{state.message}</p>}
      <button className="primary" disabled={pending}>{pending ? "Giriliyor…" : "Giriş yap"}</button>
    </form>
  );
}
