// İZOLE yerel Studio yığınına (58521) demo üyesi, çalışma alanı ve asistanı kurar ya da günceller.
//   node scripts/studio-provision.mjs <studio-worktree>     (Studio 3200'de açık olmalı; ses listesi oradan okunur)
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const worktree = process.argv[2];
const STUDIO = "http://127.0.0.1:3200";
const parse = (f) => Object.fromEntries(readFileSync(f, "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const studio = parse(`${worktree}/.env.local`);
const mine = parse(".env.local");
if (!/^http:\/\/(127\.0\.0\.1|localhost):58521\/?$/.test(studio.NEXT_PUBLIC_SUPABASE_URL)) throw new Error("izole yerel Studio yığını değil (58521 bekleniyor)");
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const set = (k, v) => { writeFileSync(".env.local", readFileSync(".env.local", "utf8").replace(new RegExp(`^${k}=.*\\n?`, "m"), "").replace(/\n*$/, "\n") + `${k}=${v}\n`, { mode: 0o600 }); mine[k] = v; };

set("LOCAL_STUDIO_URL", STUDIO);
set("LOCAL_STUDIO_SUPABASE_URL", studio.NEXT_PUBLIC_SUPABASE_URL);
set("LOCAL_STUDIO_PUBLISHABLE_KEY", studio.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
if (!mine.LOCAL_STUDIO_EMAIL) set("LOCAL_STUDIO_EMAIL", "demo-bank@studio.local");
if (!mine.LOCAL_STUDIO_PASSWORD) set("LOCAL_STUDIO_PASSWORD", randomBytes(18).toString("base64url"));

const admin = createClient(studio.NEXT_PUBLIC_SUPABASE_URL, studio.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const user = ok(await admin.auth.admin.listUsers(), "üyeler").users.find((u) => u.email === mine.LOCAL_STUDIO_EMAIL);
if (user) ok(await admin.auth.admin.updateUserById(user.id, { password: mine.LOCAL_STUDIO_PASSWORD }), "parola");
else {
  const created = ok(await admin.auth.admin.createUser({ email: mine.LOCAL_STUDIO_EMAIL, password: mine.LOCAL_STUDIO_PASSWORD, email_confirm: true }), "üye").user;
  ok(await admin.from("team_members").insert({ user_id: created.id, email: mine.LOCAL_STUDIO_EMAIL, full_name: "[DEV] Demo Bank", role: "owner", status: "active" }), "ekip");
}

const jar = new Map();
const member = createServerClient(studio.NEXT_PUBLIC_SUPABASE_URL, studio.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) },
});
ok(await member.auth.signInWithPassword({ email: mine.LOCAL_STUDIO_EMAIL, password: mine.LOCAL_STUDIO_PASSWORD }), "giriş");
const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");

let voice = process.env.STUDIO_VOICE_ID ? { id: process.env.STUDIO_VOICE_ID, name: process.env.STUDIO_VOICE_ID } : null;
if (!voice) {
  const r = await fetch(`${STUDIO}/api/studio/voices?provider=elevenlabs&language=tr`, { headers: { cookie } });
  const body = await r.json();
  if (!r.ok) throw new Error(`ses listesi: ${r.status} ${JSON.stringify(body)}`);
  console.log("sesler:", body.voices.slice(0, 12).map((v) => `${v.name} [${v.id}]`).join(" | "));
  voice = body.voices[0];
}

const clinics = ok(await member.from("clinics").select("id, slug"), "alanlar");
const clinic = clinics.find((c) => c.slug === "demo-bank") ?? ok(await member.rpc("create_clinic", { p_name: "[DEV] Demo Bank", p_slug: "demo-bank", p_timezone: "Europe/Istanbul", p_default_language: "tr" }).single(), "alan");
const config = {
  schemaVersion: 1,
  language: "tr",
  systemPrompt: readFileSync("voice/asistan.tr.md", "utf8"),
  firstMessage: { mode: "assistant_speaks_first", text: "Merhaba, Demo Bank'ın sesli asistanıyım. {{customer_name}} ile mi görüşüyorum?" },
  variables: [
    { key: "customer_name", defaultValue: "Ayşe Kaya", description: "Aranan kişinin adı" },
    { key: "today", defaultValue: "2 Aralık Çarşamba", description: "Senaryo tarihi" },
    { key: "case_session", defaultValue: "", description: "Vaka köprüsünü açar (değer gizli değildir)" },
  ],
  stt: { provider: "deepgram", model: "nova-3" },
  llm: { provider: "openai", model: "gpt-4.1-mini", temperature: 0.2 },
  tts: { provider: "elevenlabs", model: "eleven_flash_v2_5", voiceId: voice.id, voiceName: voice.name ?? "", speed: 1 },
  behavior: {
    silenceTimeoutSeconds: 30,
    maxCallDurationSeconds: 420,
    interruptions: { enabled: true, minDurationMs: 500, minWords: 0 },
    endOfTurn: { mode: "semantic", minDelayMs: 500, maxDelayMs: 3000 },
    endCall: { assistantCanEnd: true, goodbyeMessage: "" },
  },
};
const { data: found } = await member.from("assistants").select("id, draft_revision").eq("clinic_id", clinic.id).eq("name", "Teslimat asistanı").maybeSingle();
let id = found?.id;
if (id) ok(await member.rpc("save_assistant_draft", { p_assistant_id: id, p_expected_revision: found.draft_revision, p_name: "Teslimat asistanı", p_description: "", p_config: config }).single(), "kaydet");
else id = ok(await member.rpc("create_assistant", { p_clinic_id: clinic.id, p_name: "Teslimat asistanı", p_description: "", p_config: config }).single(), "oluştur").id;
set("LOCAL_STUDIO_ASSISTANT_ID", id);
console.log("Studio asistanı hazır:", id, "| ses:", voice.name);
