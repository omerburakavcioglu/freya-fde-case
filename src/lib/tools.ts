import { db, rpc } from "@/lib/db";
import { classifyReply, dateTime, localToIso, locationPhrase, parseSpokenDate, spokenWindow } from "@/lib/speech";

export type Turns = { count: number; recent: { n: number; text: string }[] };
type Slot = { slot_id: string; starts_at: string; ends_at: string; remaining: number };
type Args = Record<string, unknown>;

/** Modele giden aralık: kimlik ve söylenecek metin. Kalan yer sayısı müşteriyi ilgilendirmez. */
const speakable = (slots: Slot[]) => slots.map((s) => ({ slot_id: s.slot_id, when: spokenWindow(s.starts_at, s.ends_at) }));

/** Oturum çağrı kimliğinden çözülür; bu fonksiyon vaka ya da müşteri kimliği almaz. */
export async function runTool(name: string, sessionId: string, args: Args, turns: Turns): Promise<Record<string, unknown>> {
  const p_session = sessionId;
  switch (name) {
    case "verify_identity": {
      const date = parseSpokenDate(String(args.spoken_date ?? ""));
      // Anlaşılmayan söyleyiş karşılaştırılmaz, deneme sayılmaz.
      if (!date) return { status: "retry", note: "Tarih net anlaşılmadı. Gün, ay ve yıl olarak yeniden iste." };
      return rpc("verify_identity", { p_session, p_date: date });
    }
    case "get_delivery_options": {
      const c = await rpc<Record<string, unknown> & { slots: Slot[] }>("delivery_context", { p_session });
      if (c.status === "not_verified") return { status: c.status };
      const reservation = c.reservation as { starts_at: string; ends_at: string } | null;
      return {
        status: c.status,
        product: c.product,
        address: locationPhrase(String(c.location_type)),
        last_failed_attempt: c.last_failed_at ? dateTime(String(c.last_failed_at)).split(" ").slice(0, 3).join(" ") : null,
        cardholder_only: c.require_cardholder,
        id_required: c.require_id_check,
        existing_reservation: reservation ? spokenWindow(reservation.starts_at, reservation.ends_at) : null,
        options: speakable(c.slots),
        ...(c.status === "no_capacity"
          ? { note: "Bu hafta ilçede boş aralık yok. Başka gün ya da ilçe önerme, söz verme. Yeni yer açılırsa aranmak isteyip istemediğini sor, cevabı record_outcome no_capacity ile kaydet." }
          : {}),
      };
    }
    case "prepare_delivery": {
      const r = await rpc<Record<string, unknown> & { slot?: Slot; slots?: Slot[] }>("prepare_delivery", {
        p_session,
        p_slot: String(args.slot_id ?? ""),
        p_turn: turns.count,
      });
      if (r.status === "proposed" && r.slot) {
        return {
          status: "proposed",
          proposal_id: r.proposal_id,
          read_back: `${spokenWindow(r.slot.starts_at, r.slot.ends_at)}, ${locationPhrase(String(r.location_type))}`,
          note: "Yer henüz ayrılmadı. read_back'i tarihiyle birlikte aynen oku, açık onay iste ve bekle. Müşteri evet dışında bir şey söylerse yanıtla ve prepare_delivery'yi yeniden çağır.",
        };
      }
      return { status: r.status, ...(r.slots ? { options: speakable(r.slots) } : {}) };
    }
    case "confirm_delivery": {
      const proposal = String(args.proposal_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(proposal)) return { status: "proposal_invalid" };
      const { data: p } = await db().from("proposals").select("prepared_turn, slots(starts_at, ends_at)").eq("id", proposal).eq("session_id", p_session).maybeSingle();
      if (!p) return { status: "proposal_invalid" };
      const window = p.slots as unknown as { starts_at: string; ends_at: string };
      const reply = classifyReply(
        turns.recent.filter((t) => t.n > p.prepared_turn).map((t) => t.text),
        spokenWindow(window.starts_at, window.ends_at),
      );
      const r = await rpc<Record<string, unknown> & { slot?: Slot; slots?: Slot[] }>("confirm_delivery", {
        p_session,
        p_proposal: proposal,
        p_turn: turns.count,
        p_reply: reply,
      });
      const notes: Record<string, string> = {
        awaiting_customer: "Müşteri henüz cevap vermedi. Özeti oku ve cevabını bekle.",
        not_affirmed: "Açık bir evet yok; teklif geçersiz. Müşterinin dediğini yanıtla, sonra prepare_delivery'yi yeniden çağır.",
        proposal_invalid: "Teklif geçerli değil. prepare_delivery'yi yeniden çağır.",
      };
      return {
        status: r.status,
        ...(r.slot ? { when: spokenWindow(r.slot.starts_at, r.slot.ends_at) } : {}),
        ...(r.slots ? { options: speakable(r.slots) } : {}),
        ...(notes[String(r.status)] ? { note: notes[String(r.status)] } : {}),
      };
    }
    case "booking_status": {
      const r = await rpc<{ status: string; slot?: Slot }>("booking_status", { p_session });
      return { status: r.status, ...(r.slot ? { when: spokenWindow(r.slot.starts_at, r.slot.ends_at) } : {}) };
    }
    case "record_outcome":
      return rpc("record_outcome", {
        p_session,
        p_reason: String(args.reason ?? ""),
        p_callback_at: localToIso(args.callback_at as string | null),
        p_permission: typeof args.permission === "boolean" ? args.permission : null,
      });
    default:
      return { status: "unknown_tool" };
  }
}
