// Gerçek yerel Postgres'e karşı çalışır. DİKKAT: her testten önce demo verisini sıfırlar.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { db, rpc } from "@/lib/db";
import { runTool, type Turns } from "@/lib/tools";

const PG = "postgresql://postgres:postgres@127.0.0.1:58722/postgres";
const sql = (q: string) => execFileSync("psql", [PG, "-AtqX", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();
const turns = (...texts: string[]): Turns => ({ count: texts.length, recent: texts.map((text, i) => ({ n: i + 1, text })) });

beforeEach(() => void execFileSync("psql", [PG, "-qX", "-v", "ON_ERROR_STOP=1", "-f", "supabase/seed.sql"]));

const DOB: Record<string, string> = { "V-01": "14.03.1988", "V-02": "02.11.1975", "V-03": "27.06.1993", "V-04": "09.01.1981", "V-06": "18.12.1969", "V-08": "21.07.1984" };
const start = (caseId: string) => rpc<string>("start_session", { p_case: caseId, p_channel: "harness" });
async function verified(caseId: string) {
  const s = await start(caseId);
  expect((await runTool("verify_identity", s, { spoken_date: DOB[caseId] }, turns("ben"))).status).toBe("matched");
  return s;
}
const propose = async (s: string, slot: string, t = turns("ben", "cuma")) => (await runTool("prepare_delivery", s, { slot_id: slot }, t)) as Record<string, string>;
const confirm = (s: string, id: string, ...after: string[]) => runTool("confirm_delivery", s, { proposal_id: id }, turns("ben", "cuma", ...after));
async function book(caseId: string, slot: string) {
  const s = await verified(caseId);
  const p = await propose(s, slot);
  return { s, p, r: await confirm(s, p.proposal_id, "evet") };
}

describe("başlangıç verisi", () => {
  it("8 açık vaka, 7 yer, Kadıköy'de 1 eksik", () => {
    expect(sql("select count(*) from delivery_cases where status='open'")).toBe("8");
    expect(sql("select sum(capacity) from slots")).toBe("7");
    expect(sql("select (select count(*) from delivery_cases where district='Kadıköy') - (select sum(capacity) from slots where district='Kadıköy')")).toBe("1");
  });
});

describe("doğrulama", () => {
  it("doğrulanmadan seçenek, teklif ve rezervasyon yok", async () => {
    const s = await start("V-01");
    expect(await runTool("get_delivery_options", s, {}, turns("ben"))).toEqual({ status: "not_verified" });
    expect((await propose(s, "S-KAD-CUM")).status).toBe("not_verified");
    expect((await confirm(s, "00000000-0000-4000-8000-000000000000", "evet")).status).not.toBe("booked");
    expect(sql("select count(*) from reservations")).toBe("0");
  });
  it("iki yanlış karşılaştırma yeniden bağlanınca da kilitler; anlaşılmayan söz sayılmaz; elle sıfırlanır", async () => {
    let s = await start("V-01");
    expect((await runTool("verify_identity", s, { spoken_date: "şey" }, turns("x"))).status).toBe("retry");
    expect((await runTool("verify_identity", s, { spoken_date: "01.01.1990" }, turns("x"))).status).toBe("retry");
    s = await start("V-01"); // yeni oturum, aynı vaka
    expect(await runTool("verify_identity", s, { spoken_date: "02.01.1990" }, turns("x"))).toEqual({ status: "stop" });
    expect((await runTool("verify_identity", s, { spoken_date: DOB["V-01"] }, turns("x"))).status).toBe("stop");
    expect((await runTool("get_delivery_options", s, {}, turns("x"))).status).toBe("not_verified");
    await expect(start("V-01")).rejects.toThrow();
    await rpc("reset_verification", { p_case: "V-01" });
    await verified("V-01");
  });
  it("araç sonucu ve iz doğum tarihi taşımaz", async () => {
    const s = await verified("V-01");
    const out = JSON.stringify(await runTool("get_delivery_options", s, {}, turns("ben")));
    expect(out).not.toMatch(/1988|14\.03|Mehmet|Zeynep/);
    expect(sql("select coalesce(string_agg(case_events::text, ' '), '') from case_events")).not.toMatch(/1988/);
  });
});

describe("rezervasyon", () => {
  it("peş peşe araç çağrısı rezervasyon yapamaz, sonraki evet yapar", async () => {
    const s = await verified("V-01");
    const p = await propose(s, "S-KAD-CUM");
    expect((await confirm(s, p.proposal_id)).status).toBe("awaiting_customer");
    expect(sql("select count(*) from reservations")).toBe("0");
    expect((await confirm(s, p.proposal_id, "Evet")).status).toBe("booked");
    expect(sql("select status from delivery_cases where id='V-01'")).toBe("reserved");
  });
  it("teklif yer tüketmez; düzeltme eski teklifi geçersiz kılar", async () => {
    const s = await verified("V-01");
    const first = await propose(s, "S-KAD-PER");
    expect(sql("select count(*) from reservations")).toBe("0");
    const second = await propose(s, "S-KAD-CUM", turns("ben", "perşembe", "pardon cuma"));
    expect((await confirm(s, first.proposal_id, "x", "evet")).status).toBe("proposal_invalid");
    expect((await runTool("confirm_delivery", s, { proposal_id: second.proposal_id }, turns("ben", "perşembe", "pardon cuma", "evet"))).status).toBe("booked");
    expect(sql("select slot_id from reservations")).toBe("S-KAD-CUM");
  });
  it("evet olmayan cevap teklifi geçersiz kılar", async () => {
    const s = await verified("V-01");
    const p = await propose(s, "S-KAD-CUM");
    expect((await confirm(s, p.proposal_id, "eşim alabilir mi")).status).toBe("not_affirmed");
    expect((await confirm(s, p.proposal_id, "eşim alabilir mi", "evet")).status).toBe("proposal_invalid");
  });
  it("son yer için iki müşteri yarışır, yalnızca biri alır", async () => {
    const [a, b] = [await verified("V-01"), await verified("V-03")];
    const [pa, pb] = [await propose(a, "S-KAD-CUM"), await propose(b, "S-KAD-CUM")];
    const results = await Promise.all([confirm(a, pa.proposal_id, "evet"), confirm(b, pb.proposal_id, "evet")]);
    expect(results.map((r) => r.status).sort()).toEqual(["booked", "slot_unavailable"]);
    expect(sql("select count(*) from reservations where slot_id='S-KAD-CUM'")).toBe("1");
    expect((results.find((r) => r.status === "slot_unavailable")!.options as unknown[]).length).toBe(1); // Perşembe önerilir
  });
  it("yinelenen onay istekleri tek rezervasyon üretir", async () => {
    const s = await verified("V-01");
    const p = await propose(s, "S-KAD-CUM");
    const all = await Promise.all(Array.from({ length: 5 }, () => confirm(s, p.proposal_id, "evet")));
    expect(all.every((r) => r.status === "booked")).toBe(true);
    expect(sql("select count(*) from reservations")).toBe("1");
    expect((await runTool("booking_status", s, {}, turns("ben"))).status).toBe("booked");
  });
  it("başka ilçenin ve geçmiş haftanın aralığı reddedilir", async () => {
    const s = await verified("V-01");
    expect((await propose(s, "S-SIS-CUM")).status).toBe("slot_unavailable");
  });
});

describe("kapasite", () => {
  it("Kadıköy dolunca izin kaydedilir; kurye yer açınca seçenek veriden gelir", async () => {
    await book("V-01", "S-KAD-PER");
    await book("V-02", "S-KAD-CUM");
    const s = await verified("V-03");
    const opts = await runTool("get_delivery_options", s, {}, turns("ben"));
    expect(opts).toMatchObject({ status: "no_capacity", options: [] });
    expect((await runTool("record_outcome", s, { reason: "no_capacity" }, turns("ben"))).status).toBe("permission_required");
    expect((await runTool("record_outcome", s, { reason: "no_capacity", permission: true }, turns("ben"))).status).toBe("recorded");
    expect(sql("select status, capacity_call_permission from delivery_cases where id='V-03'")).toBe("follow_up|t");
    expect(await rpc("courier_set_capacity", { p_courier: "kurye-1", p_slot: "S-KAD-CUM", p_capacity: 2 })).toEqual({ status: "ok" });
    const again = await verified("V-03");
    expect(((await runTool("get_delivery_options", again, {}, turns("ben"))).options as unknown[]).length).toBe(1);
  });
  it("kurye taahhüdün altına inemez ve başka kuryenin aralığına dokunamaz", async () => {
    await book("V-01", "S-KAD-PER");
    expect((await rpc("courier_set_capacity", { p_courier: "kurye-1", p_slot: "S-KAD-PER", p_capacity: 0 })).status).toBe("below_commitments");
    await expect(rpc("courier_set_capacity", { p_courier: "kurye-2", p_slot: "S-KAD-PER", p_capacity: 3 })).rejects.toThrow("slot_not_found");
  });
  it("yeni ilçe ve aralık yalnızca veriyle çalışır", async () => {
    sql(`insert into slots values ('T-1','2026-W49','kurye-2','Üsküdar','2026-12-04 10:00+03','2026-12-04 12:30+03',1);
         update delivery_cases set district='Üsküdar' where id='V-08'`);
    const s = await verified("V-08");
    expect((await runTool("get_delivery_options", s, {}, turns("ben"))).options).toEqual([{ slot_id: "T-1", when: "4 Aralık Cuma, sabah on ile on iki buçuk arasında" }]);
  });
});

describe("sonuçlar", () => {
  it("geri arama doğrulamasız kaydedilir ama geçersiz saat reddedilir", async () => {
    const s = await start("V-04");
    expect((await runTool("record_outcome", s, { reason: "callback_requested", callback_at: "2026-12-02T22:00" }, turns("x"))).status).toBe("invalid_callback_time");
    expect((await runTool("record_outcome", s, { reason: "callback_requested", callback_at: "2026-12-02T15:00" }, turns("x"))).status).toBe("recorded");
    expect(sql("select status from delivery_cases where id='V-04'")).toBe("callback");
    expect(sql("select count(*) from reservations")).toBe("0");
  });
  it("cevapsız arama sınırlıdır", async () => {
    await rpc("record_no_answer", { p_case: "V-06" });
    expect(sql("select status from delivery_cases where id='V-06'")).toBe("open");
    await rpc("record_no_answer", { p_case: "V-06" });
    expect(sql("select status, status_reason from delivery_cases where id='V-06'")).toBe("review|no_answer");
  });
});

describe("kurye teslimatı", () => {
  it("erken, kimliksiz ve yetkisiz bildirim reddedilir; banka sonucu görür", async () => {
    const { r } = await book("V-01", "S-KAD-PER");
    expect(r.status).toBe("booked");
    const id = sql("select id from reservations");
    const report = (p_courier: string, p_type: string, p_id_checked: boolean | null = null, p_reason: string | null = null) =>
      rpc("courier_report", { p_courier, p_reservation: id, p_type, p_reason, p_id_checked });
    expect((await report("kurye-1", "out_for_delivery")).status).toBe("too_early");
    sql("update policy set demo_now='2026-12-03 09:30+03'");
    await expect(report("kurye-2", "out_for_delivery")).rejects.toThrow();
    expect((await report("kurye-1", "out_for_delivery")).status).toBe("ok");
    expect((await report("kurye-1", "delivered", false)).status).toBe("id_check_required");
    expect((await report("kurye-1", "delivered", true)).status).toBe("ok");
    expect(sql("select status from delivery_cases where id='V-01'")).toBe("delivered");
    const { data } = await db().from("courier_events").select("type, id_checked").order("id");
    expect(data).toEqual([{ type: "out_for_delivery", id_checked: null }, { type: "delivered", id_checked: true }]);
  });
});

describe("yetki", () => {
  it("anon API'den tablo ve fonksiyon erişimi yok; sunucu anahtarı doğum tarihine erişemez", async () => {
    const anonKey = execFileSync("supabase", ["status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).match(/^PUBLISHABLE_KEY="?([^"\n]+)/m)![1];
    const anon = createClient(process.env.CASE_SUPABASE_URL!, anonKey);
    expect((await anon.from("customers").select("*")).error).toBeTruthy();
    expect((await anon.rpc("start_session", { p_case: "V-01" })).error).toBeTruthy();
    expect((await db().schema("private").from("customer_identity").select("*")).error).toBeTruthy();
  });
});

describe("araç ucu (HTTP sözleşmesi)", () => {
  it("sırsız, yanlış çağrı kimlikli ve kapanmış oturumlu istekleri reddeder", async () => {
    const { POST } = await import("@/app/api/voice/tools/[tool]/route");
    const { NextRequest } = await import("next/server");
    const hit = (secret: string, call: string, tool = "get_delivery_options") =>
      POST(new NextRequest("http://x/api", { method: "POST", headers: { authorization: `Bearer ${secret}`, "x-studio-call-id": call }, body: JSON.stringify({ args: {}, turns: turns("ben") }) }), { params: Promise.resolve({ tool }) });
    const call = "33333333-3333-4333-8333-333333333333";
    const s = await start("V-01");
    await rpc("bind_session", { p_session: s, p_studio_call: call });
    const secret = process.env.CASE_BRIDGE_SECRET!;
    expect((await hit("yanlis", call)).status).toBe(401);
    expect((await hit(secret, "44444444-4444-4444-8444-444444444444")).status).toBe(403);
    expect(await (await hit(secret, call)).json()).toEqual({ status: "not_verified" });
    await rpc("end_session", { p_session: s });
    expect((await hit(secret, call)).status).toBe(403);
  });
});
