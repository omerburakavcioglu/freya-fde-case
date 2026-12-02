export const LANE: Record<string, string> = { ara: "Şimdi aranabilir", bekle: "Bekliyor", takip: "Takip", planli: "Planlandı", kapali: "Kapandı" };
export const RES_STATUS: Record<string, string> = { active: "Rezerve", out_for_delivery: "Dağıtımda", failed: "Teslim edilemedi", delivered: "Teslim edildi" };
export const SOURCE: Record<string, string> = { studio: "Sesli görüşme", harness: "Araç düzeneği", demo_setup: "Demo kurulumu" };
export const FAIL_REASON: Record<string, string> = { not_at_address: "Müşteri adreste yoktu", id_missing: "Kimlik gösterilemedi", not_cardholder: "Kart sahibi orada değildi", refused: "Müşteri kartı almadı", address_problem: "Adres bulunamadı" };
const EVENT: Record<string, string> = {
  session_started: "Oturum açıldı", session_ended: "Oturum kapandı", verify_identity: "Kimlik doğrulama", get_delivery_options: "Aralıklar sorgulandı", prepare_delivery: "Teklif hazırlandı",
  confirm_delivery: "Rezervasyon onayı", record_outcome: "Görüşme sonucu", no_answer: "Cevap yok", verification_reset: "Doğrulama kilidi kaldırıldı", courier_out_for_delivery: "Kurye dağıtıma çıktı",
  courier_failed: "Kurye teslim edemedi", courier_delivered: "Kurye teslim etti",
};
const STATUS: Record<string, string> = {
  ok: "Tamam", studio: "Sesli görüşme", harness: "Araç düzeneği", matched: "Eşleşti", retry: "Eşleşmedi", stop: "Durduruldu", not_verified: "Doğrulanmadı", no_capacity: "Yer yok", already_reserved: "Zaten rezerve", proposed: "Onay bekliyor",
  slot_unavailable: "Aralık dolu", awaiting_customer: "Müşteri yanıtı yok", not_affirmed: "Onay alınmadı", proposal_invalid: "Teklif geçersiz", booked: "Rezerve edildi", wrong_person: "Başka kişi", verification_declined: "Doğrulama istenmedi",
  callback_requested: "Geri arama istedi", invalid_callback_time: "Geri arama saati uygun değil", declined_delivery: "Teslimatı istemedi", address_review: "Adres incelemesi", slot_mismatch: "Aralıklar uymadı", delivery_discrepancy: "Uyuşmazlık", ...FAIL_REASON,
};
export const eventLabel = (n: string) => EVENT[n] ?? n;
export const statusLabel = (s: string) => STATUS[s] ?? s;
export const statusTone = (s: string) => (["ok", "matched", "booked"].includes(s) ? "ok" : ["stop", "not_affirmed", "slot_unavailable", "not_verified", "proposal_invalid"].includes(s) || s in FAIL_REASON ? "bad" : ["retry", "no_capacity", "awaiting_customer"].includes(s) ? "warn" : "");
