// KAYIT SONRASI EK (3 Aralık 2026). Bir sentetik vaka için 20 dakikalık oturum açar, rastgele çağrı kimliğine bağlar.
//   node --env-file=.env.local ek/2026-12-03-freya/oturum.mjs V-04
// Kaynak "Araç düzeneği" görünür: bu yol sesli görüşme kanıtı değildir.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export async function openSession(caseId) {
  const url = process.env.CASE_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url)) throw new Error("Yalnızca yerel Supabase kabul edilir. Önce: npm run env");
  const db = createClient(url, process.env.CASE_SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const call = async (name, args) => { const { data, error } = await db.rpc(name, args); if (error) throw new Error(`${name}: ${error.message}`); return data; };
  const callId = randomUUID();
  await call("bind_session", { p_session: await call("start_session", { p_case: caseId, p_channel: "harness" }), p_studio_call: callId });
  return callId;
}

if (import.meta.filename === process.argv[1]) {
  if (!/^V-0[1-8]$/.test(process.argv[2] ?? "")) { console.error("kullanım: oturum.mjs V-01 … V-08"); process.exit(1); }
  console.log(`X-Studio-Call-Id: ${await openSession(process.argv[2])}   (20 dakika geçerli; aynı vakada yeni oturum eskisini kapatır)`);
}
