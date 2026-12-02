import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Demo girişi: erişim kodu → imzalı, httpOnly çerez. Rol yalnızca buradan okunur, URL rol vermez. */
export type Session = { role: "bank" } | { role: "courier"; courierId: string };
const COOKIE = "fde_oturum";
const MAX_AGE = 8 * 3600;

const sign = (payload: string) => createHmac("sha256", process.env.SESSION_SECRET!).update(payload).digest("base64url");
const same = (a: string, b: string) => {
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(a), h(b));
};

export function sessionForCode(code: string): Session | null {
  const given = code.trim();
  if (!given || !process.env.SESSION_SECRET) return null;
  if (process.env.BANK_ACCESS_CODE && same(given, process.env.BANK_ACCESS_CODE)) return { role: "bank" };
  for (const pair of (process.env.COURIER_ACCESS_CODES ?? "").split(",")) {
    const [courierId, secret] = pair.split(":");
    if (secret && same(given, secret)) return { role: "courier", courierId };
  }
  return null;
}

export async function signIn(session: Session) {
  const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, { httpOnly: true, sameSite: "strict", path: "/", maxAge: MAX_AGE, secure: process.env.COOKIE_SECURE === "1" });
}
export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const [payload, mac] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!payload || !mac || !same(mac, sign(payload))) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session & { exp: number };
  return data.exp > Date.now() ? data : null;
}

export async function requireBank(): Promise<void> {
  if ((await getSession())?.role !== "bank") redirect("/giris?rol=banka");
}
export async function requireCourier(): Promise<string> {
  const s = await getSession();
  if (s?.role !== "courier") redirect("/giris?rol=kurye");
  return s.courierId;
}
