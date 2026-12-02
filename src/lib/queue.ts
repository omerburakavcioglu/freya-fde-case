/** Banka iş kuyruğu: basit, açıklanabilir, yalnızca veriye bakar. Yaş ve adres türü sıralamaya girmez. */
export type SlotView = { id: string; district: string; courier_id: string; starts_at: string; ends_at: string; capacity: number; used: number };
export type CaseRow = {
  id: string; district: string; status: string; status_reason: string | null; callback_at: string | null;
  capacity_call_permission: boolean | null; call_attempts: number; last_attempt_at: string | null;
  verification_locked: boolean; failed_at: string | null;
};
export type Policy = { now: string; retryAfterMs: number };
export type Lane = "ara" | "bekle" | "takip" | "planli" | "kapali";
export type Placed<T> = T & { lane: Lane; why: string; callable: boolean; rank: [number, string, string, string] };

const hm = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Randevu kapanışı verilmediği için aralığın başlangıcı son andır. */
export const openSlots = (slots: SlotView[], district: string, now: string) =>
  slots.filter((s) => s.district === district && Date.parse(s.starts_at) > Date.parse(now) && s.capacity > s.used).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

export function placeCase<T extends CaseRow>(c: T, slots: SlotView[], policy: Policy): Placed<T> {
  const now = Date.parse(policy.now);
  const next = openSlots(slots, c.district, policy.now)[0];
  const put = (lane: Lane, why: string, group = 9, key = "", callable = lane === "ara"): Placed<T> => ({ ...c, lane, why, callable, rank: [group, key, c.failed_at ?? "", c.id] });

  if (c.status === "reserved") return put("planli", "Teslimat planlandı");
  if (c.status === "delivered") return put("kapali", "Kart teslim edildi");
  if (c.status === "closed") return put("kapali", "Müşteri teslimatı istemedi");
  if (c.verification_locked) return put("takip", "Doğrulama kilitli; banka incelemesi gerekiyor", 5);
  if (c.status === "review") {
    const reasons: Record<string, string> = {
      no_answer: "Arama hakkı doldu, müşteri açmadı", wrong_person: "Telefonu başka biri açtı", address_review: "Adres değişikliği talebi",
      verification_declined: "Müşteri doğrulamayı istemedi", delivery_discrepancy: "Müşteri gönderiyi tanımıyor ya da kartı aldığını söylüyor",
      courier_failed: "Kurye teslim edemedi", verification_failed: "Doğrulama başarısız",
    };
    return put("takip", reasons[c.status_reason ?? ""] ?? "Banka incelemesi", 5);
  }
  if (c.status === "callback" && c.callback_at) {
    if (Date.parse(c.callback_at) > now) return put("bekle", `Müşteri ${hm(c.callback_at)} için geri arama istedi`, 3, c.callback_at);
    if (!c.call_attempts || !c.last_attempt_at || now >= Date.parse(c.last_attempt_at) + policy.retryAfterMs)
      return put("ara", "Müşterinin istediği geri arama saati geldi", 0, c.callback_at);
  }
  if (c.status === "follow_up") {
    if (c.status_reason === "slot_mismatch") return put("takip", `Mevcut aralıklar müşteriye uymadı${c.capacity_call_permission ? "; yeni aralık için arama izni var" : ""}`, 4);
    if (c.capacity_call_permission !== true) return put("takip", "Yer yok; müşteri yeni yer için aranmak istemedi", 4);
    return next ? put("ara", `Yeni yer açıldı ve müşterinin izni var (${hm(next.starts_at)})`, 1, next.starts_at) : put("bekle", "Yer açılırsa aranacak; müşterinin izni var", 3, "9");
  }
  if (c.call_attempts > 0 && c.last_attempt_at && now < Date.parse(c.last_attempt_at) + policy.retryAfterMs)
    return put("bekle", `Cevap yoktu; ${hm(new Date(Date.parse(c.last_attempt_at) + policy.retryAfterMs).toISOString())} sonrası yeniden aranacak`, 3, c.last_attempt_at);
  if (!next) return put("takip", "İlçede yer kalmadı; arama yalnızca gecikmeyi bildirmek ve izin almak için", 4, "", true);
  return put("ara", `${c.call_attempts ? "İkinci arama. " : ""}İlçedeki ilk boş aralık ${hm(next.starts_at)} başlıyor`, 2 + (c.call_attempts ? 0.5 : 0), next.starts_at);
}

export function buildQueue<T extends CaseRow>(cases: T[], slots: SlotView[], policy: Policy): Placed<T>[] {
  return cases
    .map((c) => placeCase(c, slots, policy))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1].localeCompare(b.rank[1]) || a.rank[2].localeCompare(b.rank[2]) || a.rank[3].localeCompare(b.rank[3]));
}
