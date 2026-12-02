// KAYIT SONRASI EK (3 Aralık 2026). Geçit → uygulama → yerel Postgres sözleşme denemesi. Ses ya da Freya İÇERMEZ.
// Müşteri sözlerini bu betik yazar (gerçek worker'ın yaptığı işi taklit eder). V-06'ya rezervasyon, V-08'e sonuç yazar.
//   node --env-file=.env.local ek/2026-12-03-freya/sozlesme-testi.mjs
import assert from "node:assert/strict";
import { openSession } from "./oturum.mjs";

const GATE = "http://127.0.0.1:3310";
const secret = process.env.CASE_BRIDGE_SECRET;
const turns = (...texts) => ({ count: texts.length, recent: texts.map((text, i) => ({ n: i + 1, text })) });
async function hit(callId, tool, args, t, token = secret) {
  const r = await fetch(`${GATE}/api/voice/tools/${tool}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-studio-call-id": callId },
    body: JSON.stringify({ args, turns: t }),
  });
  const body = await r.json();
  console.log(r.status, tool, JSON.stringify(body));
  return { http: r.status, ...body };
}

for (const p of ["/banka", "/kurye", "/giris", "/", "/api/voice/tools/../../banka", "/api/voice/tools/baska", "/api/voice/tools/verify_identity?x=1"]) assert.equal((await fetch(GATE + p, { method: "POST" })).status, 404, p);
assert.equal((await fetch(`${GATE}/api/voice/tools/verify_identity`)).status, 404);
console.log("geçit: diğer yollar ve GET → 404");

const a = await openSession("V-06");
assert.equal((await hit(a, "get_delivery_options", {}, turns(), "yanlis")).http, 401);
assert.equal((await hit("44444444-4444-4444-8444-444444444444", "get_delivery_options", {}, turns())).http, 403);
assert.equal((await hit(a, "get_delivery_options", {}, undefined)).http, 400); // güvenilir söz zarfı yok
assert.equal((await hit(a, "get_delivery_options", {}, turns())).status, "not_verified");
assert.equal((await hit(a, "verify_identity", { spoken_date: "on sekiz aralık" }, turns("Benim"))).status, "retry");

console.log("\n— sabit boş söz zarfı: onay YAPILAMAZ");
const none = turns();
assert.equal((await hit(a, "verify_identity", { spoken_date: "on sekiz aralık bin dokuz yüz altmış dokuz" }, none)).status, "matched");
const slot = (await hit(a, "get_delivery_options", {}, none)).options[0].slot_id;
const p0 = await hit(a, "prepare_delivery", { slot_id: slot }, none);
assert.equal(p0.status, "proposed");
assert.equal((await hit(a, "confirm_delivery", { proposal_id: p0.proposal_id, confirmed: true, reply: "evet" }, none)).status, "awaiting_customer");

console.log("\n— çalışma zamanı söz zarfı (betik taklit eder)");
const before = ["Benim", "Cuma olsun"];
const p = await hit(a, "prepare_delivery", { slot_id: slot }, turns(...before));
assert.equal((await hit(a, "confirm_delivery", { proposal_id: p.proposal_id }, turns(...before))).status, "awaiting_customer");
assert.equal((await hit(a, "confirm_delivery", { proposal_id: p.proposal_id }, turns(...before, "Evet, onaylıyorum"))).status, "booked");
assert.equal((await hit(a, "booking_status", {}, turns(...before))).status, "booked");

console.log("\n— görüşme sonucu");
const b = await openSession("V-08");
assert.equal((await hit(b, "record_outcome", { reason: "callback_requested", callback_at: "2026-12-02T22:00" }, turns("Meşgulüm"))).status, "invalid_callback_time");
assert.equal((await hit(b, "record_outcome", { reason: "callback_requested", callback_at: "2026-12-02T15:00" }, turns("Meşgulüm"))).status, "recorded");
console.log("\nTAMAM: geçit, yetki, beş işlem ve booking_status sözleşmesi. Ses ve Freya denenmedi.");
