import "server-only";
import { createServerClient } from "@supabase/ssr";

/**
 * Canlı Volina Studio API istemcisi (sunucudan sunucuya). Anahtar tarayıcıya gitmez; tarayıcı
 * yalnızca tek odaya bağlı, kısa ömürlü LiveKit bağlantı bilgisini alır.
 *
 * Kaynaktan doğrulanan sözleşme (volina-studio 444d7d1): `Authorization: Bearer vsk_…`,
 * `X-Volina-Tenant`, asistan = assistantId + versionId (GET /api/integration/v1/assistants).
 *
 * POST /api/integration/v1/browser-sessions HENÜZ YOK; önerilen uçtur (bkz. docs/STUDIO-BOSLUK.md).
 * Yokken 404 döner ve arayüz bunu açıkça söyler. Yedek ya da sahte ses yoktur.
 */
const base = () => (process.env.STUDIO_API_URL || "https://studio.volina.ai").replace(/\/$/, "");
const headers = () => ({
  Authorization: `Bearer ${process.env.STUDIO_API_KEY}`,
  ...(process.env.STUDIO_TENANT_ID ? { "X-Volina-Tenant": process.env.STUDIO_TENANT_ID } : {}),
});
const call = (path: string, init: RequestInit = {}) =>
  fetch(`${base()}${path}`, { ...init, headers: { ...headers(), ...init.headers }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });

export type StudioStatus = { ready: boolean; message: string; assistantId?: string; versionId?: string };
type Listed = { assistantId: string; name: string; currentVersionId: string | null };

const ERRORS: Record<string, string> = {
  credential_invalid: "Studio anahtarı geçersiz ya da iptal edilmiş.",
  scope_missing: "Studio anahtarının yetkisi eksik (assistants:read ve calls:write gerekir).",
  tenant_not_authorized: "Studio anahtarı bu kiracıya bağlı değil (STUDIO_TENANT_ID).",
  tenant_required: "Studio anahtarı birden çok kiracıya bağlı; STUDIO_TENANT_ID gerekli.",
  capacity_reached: "Studio'da eşzamanlı görüşme sınırı dolu. Biraz sonra yeniden deneyin.",
};
const errorOf = async (r: Response) => {
  const body = (await r.json().catch(() => ({}))) as { error?: string };
  return ERRORS[body.error ?? ""] ?? `Studio isteği reddetti (${r.status}).`;
};

/**
 * LOCAL_STUDIO_URL varsa: aynı makinedeki Studio'nun tarayıcı ses testi (POST /api/studio/test-sessions),
 * panelin yaptığı gibi bir Studio üyesinin oturumuyla. Yalnızca 127.0.0.1 kabul edilir.
 */
const local = () => {
  const url = process.env.LOCAL_STUDIO_URL;
  return url && /^http:\/\/127\.0\.0\.1:\d+$/.test(url) ? url : null;
};
async function localCookie(): Promise<string> {
  const jar = new Map<string, string>();
  const client = createServerClient(process.env.LOCAL_STUDIO_SUPABASE_URL!, process.env.LOCAL_STUDIO_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (all) => all.forEach((c) => jar.set(c.name, c.value)) },
  });
  const { error } = await client.auth.signInWithPassword({ email: process.env.LOCAL_STUDIO_EMAIL!, password: process.env.LOCAL_STUDIO_PASSWORD! });
  if (error) throw new Error("studio_login_failed");
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}
async function startLocal(url: string, variables: Record<string, string>): Promise<StudioCall | { error: string }> {
  try {
    const r = await fetch(`${url}/api/studio/test-sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: await localCookie() },
      body: JSON.stringify({ assistantId: process.env.LOCAL_STUDIO_ASSISTANT_ID, variables }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await r.json().catch(() => ({}))) as Partial<StudioCall> & { error?: string };
    if (!r.ok || !body.callId || !body.url || !body.token) return { error: ERRORS[body.error ?? ""] ?? `Yerel Studio görüşmeyi başlatmadı (${body.error ?? r.status}).` };
    return { callId: body.callId, url: body.url, token: body.token };
  } catch {
    return { error: "Yerel Studio'ya ulaşılamadı. scripts/studio-local.sh çalışıyor mu?" };
  }
}

export async function studioStatus(): Promise<StudioStatus> {
  const url = local();
  if (url) {
    const up = await fetch(`${url}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
    return up ? { ready: true, message: "Yerel Studio bağlı." } : { ready: false, message: "Yerel Studio kapalı. scripts/studio-local.sh ile başlatın." };
  }
  if (!process.env.STUDIO_API_KEY) return { ready: false, message: "STUDIO_API_KEY tanımlı değil. Anahtarı .env.local dosyasına ekleyip uygulamayı yeniden başlatın." };
  if (!process.env.STUDIO_ASSISTANT_ID) return { ready: false, message: "STUDIO_ASSISTANT_ID tanımlı değil. Studio'daki yayınlanmış asistanın UUID'sini ekleyin." };
  try {
    const r = await call("/api/integration/v1/assistants");
    if (!r.ok) return { ready: false, message: await errorOf(r) };
    const { assistants } = (await r.json()) as { assistants: Listed[] };
    const found = assistants.find((a) => a.assistantId === process.env.STUDIO_ASSISTANT_ID);
    if (!found) return { ready: false, message: "Asistan bu anahtarın çalışma alanında bulunamadı ya da yayınlanmamış." };
    if (!found.currentVersionId) return { ready: false, message: "Asistanın yayınlanmış sürümü yok." };
    return { ready: true, message: `Studio bağlı: ${found.name}`, assistantId: found.assistantId, versionId: found.currentVersionId };
  } catch {
    return { ready: false, message: "Studio'ya ulaşılamadı. Bağlantıyı denetleyin." };
  }
}

export type StudioCall = { callId: string; url: string; token: string };

export async function startStudioSession(sessionId: string, variables: Record<string, string>): Promise<StudioCall | { error: string }> {
  const url = local();
  if (url) return startLocal(url, variables);
  const status = await studioStatus();
  if (!status.ready) return { error: status.message };
  try {
    const r = await call("/api/integration/v1/browser-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": `freya-session-${sessionId}` },
      body: JSON.stringify({ assistantId: status.assistantId, versionId: status.versionId, variables }),
    });
    if (r.status === 404 || r.status === 405) {
      return { error: "Canlı Studio API anahtarıyla tarayıcı görüşmesi başlatmayı henüz desteklemiyor. Gereken değişiklik: docs/STUDIO-BOSLUK.md" };
    }
    if (!r.ok) return { error: await errorOf(r) };
    const body = (await r.json()) as StudioCall;
    return body.callId && body.url && body.token ? { callId: body.callId, url: body.url, token: body.token } : { error: "Studio beklenmeyen yanıt verdi." };
  } catch {
    return { error: "Studio'ya ulaşılamadı. Görüşme başlamadı." };
  }
}
