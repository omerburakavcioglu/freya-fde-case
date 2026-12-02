"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireBank, requireCourier, sessionForCode, signIn, signOut } from "@/lib/auth";
import { db, rpc } from "@/lib/db";
import { dateTime } from "@/lib/speech";
import { startStudioSession, type StudioCall } from "@/lib/studio";
import { runTool, type Turns } from "@/lib/tools";

export type Result = { ok: boolean; message: string };

export async function login(_: Result | null, form: FormData): Promise<Result> {
  const session = sessionForCode(String(form.get("kod") ?? ""));
  if (!session) return { ok: false, message: "Erişim kodu tanınmadı. Kodu .env.local dosyasından kontrol edin." };
  await signIn(session);
  redirect(session.role === "bank" ? "/banka" : "/kurye");
}
export async function logout() {
  await signOut();
  redirect("/giris");
}

const failText = (e: unknown) => {
  const m = e instanceof Error ? e.message : "";
  if (m.includes("case_not_callable")) return "Bu vaka şu anda aranamaz.";
  if (m.includes("verification_locked")) return "Doğrulama kilitli. Önce kilidi kaldırın.";
  return "İşlem tamamlanamadı. Sayfayı yenileyip yeniden deneyin.";
};

// ── Banka ────────────────────────────────────────────────────────────────
export async function startVoice(caseId: string): Promise<(StudioCall & { sessionId: string }) | { error: string }> {
  await requireBank();
  let sessionId: string;
  try {
    sessionId = await rpc<string>("start_session", { p_case: caseId, p_channel: "studio" });
  } catch (e) {
    return { error: failText(e) };
  }
  const [{ data: c }, { data: p }] = await Promise.all([
    db().from("delivery_cases").select("customers(full_name)").eq("id", caseId).single(),
    db().from("policy").select("demo_now").single(),
  ]);
  const customer = (c as unknown as { customers: { full_name: string } }).customers.full_name;
  const call = await startStudioSession(sessionId, { customer_name: customer, today: dateTime(p!.demo_now), case_session: "1" });
  if ("error" in call) {
    await rpc("end_session", { p_session: sessionId });
    return call;
  }
  try {
    await rpc("bind_session", { p_session: sessionId, p_studio_call: call.callId });
  } catch {
    await rpc("end_session", { p_session: sessionId });
    return { error: "Görüşme vakaya bağlanamadı ve kapatıldı." };
  }
  return { ...call, sessionId };
}
export async function endVoice(sessionId: string) {
  await requireBank();
  await rpc("end_session", { p_session: sessionId });
  revalidatePath("/banka");
}
export async function noAnswer(caseId: string): Promise<Result> {
  await requireBank();
  try {
    await rpc("record_no_answer", { p_case: caseId });
  } catch (e) {
    return { ok: false, message: failText(e) };
  }
  revalidatePath("/banka");
  return { ok: true, message: "Cevap vermedi olarak kaydedildi." };
}
export async function unlockVerification(caseId: string): Promise<Result> {
  await requireBank();
  await rpc("reset_verification", { p_case: caseId });
  revalidatePath("/banka");
  return { ok: true, message: "Doğrulama kilidi kaldırıldı." };
}

// Araç düzeneği: sesli görüşme DEĞİLDİR. Asistanın kullandığı aynı runTool'u çalıştırır; DEMO_HARNESS=1 ister.
export async function harnessStart(caseId: string): Promise<{ sessionId: string } | { error: string }> {
  await requireBank();
  if (process.env.DEMO_HARNESS !== "1") return { error: "Düzenek kapalı." };
  try {
    return { sessionId: await rpc<string>("start_session", { p_case: caseId, p_channel: "harness" }) };
  } catch (e) {
    return { error: failText(e) };
  }
}
export async function harnessTool(sessionId: string, tool: string, args: Record<string, unknown>, turns: Turns) {
  await requireBank();
  const { data } = await db().from("voice_sessions").select("channel").eq("id", sessionId).maybeSingle();
  if (process.env.DEMO_HARNESS !== "1" || data?.channel !== "harness") return { status: "not_allowed" };
  try {
    const result = await runTool(tool, sessionId, args, turns);
    revalidatePath("/banka");
    return result;
  } catch {
    return { status: "tool_failed" };
  }
}

// ── Kurye ────────────────────────────────────────────────────────────────
const COURIER_TEXT: Record<string, string> = {
  ok: "Kaydedildi.", below_commitments: "Yer sayısı, rezerve edilmiş işlerin altına inemez.", window_started: "Başlamış aralığın yeri değiştirilemez.", invalid: "Yer sayısı geçersiz.",
  too_early: "Bu teslimatın günü henüz gelmedi.", already_final: "Bu iş zaten sonuçlandı.", already_out: "Dağıtıma çıktı bilgisi zaten var.", not_out_yet: "Önce “Dağıtıma çıktı” bildirin.",
  id_check_required: "Kart sahibinin kimliğini gördüğünüzü onaylayın.", reason_required: "Teslim edilememe nedenini seçin.",
};
async function courierCall(name: string, args: Record<string, unknown>): Promise<Result> {
  try {
    const r = await rpc<{ status: string }>(name, args);
    revalidatePath("/kurye");
    return { ok: r.status === "ok", message: COURIER_TEXT[r.status] ?? "İşlem tamamlanamadı." };
  } catch {
    return { ok: false, message: "Bu kayıt size atanmış değil ya da artık yok." };
  }
}
export async function setCapacity(slotId: string, capacity: number): Promise<Result> {
  const courier = await requireCourier();
  if (!Number.isInteger(capacity) || capacity < 0) return { ok: false, message: COURIER_TEXT.invalid };
  return courierCall("courier_set_capacity", { p_courier: courier, p_slot: slotId, p_capacity: capacity });
}
export async function reportDelivery(reservationId: string, type: "out_for_delivery" | "failed" | "delivered", reason: string | null, idChecked: boolean): Promise<Result> {
  const courier = await requireCourier();
  return courierCall("courier_report", { p_courier: courier, p_reservation: reservationId, p_type: type, p_reason: reason, p_id_checked: idChecked });
}
