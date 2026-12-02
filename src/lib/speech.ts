/** Türkçe konuşma metni → tarih ve onay sınıflandırması. Saf fonksiyonlar, veri tutmaz. */

const UNITS: Record<string, number> = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const TENS: Record<string, number> = { on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90 };
const MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];

export const normalize = (text: string) =>
  text.toLocaleLowerCase("tr").replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

/** "ondört", "bindokuzyüz" gibi bitişik yazımları ayırır. */
function splitCompound(word: string): string[] {
  const parts = [...Object.keys(TENS), ...Object.keys(UNITS), "yüz", "bin"].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let rest = word;
  while (rest) {
    const hit = parts.find((p) => rest.startsWith(p));
    if (!hit) return [word];
    out.push(hit);
    rest = rest.slice(hit.length);
  }
  return out;
}

/** Yan yana sayı sözcüklerini ve rakamları sayılara çevirir; ay adlarını {month} yapar. */
function numbersOf(text: string): ({ n: number } | { month: number })[] {
  const tokens = normalize(text)
    .replace(/[.,/\-]/g, " ")
    .split(" ")
    .filter(Boolean)
    .flatMap((w) => (/^\d+$/.test(w) ? [w] : splitCompound(w.replace(/'.*$/, ""))));
  const out: ({ n: number } | { month: number })[] = [];
  let total = 0;
  let current = 0;
  let last: "unit" | "ten" | "yüz" | "bin" | null = null;
  const flush = () => {
    if (last) out.push({ n: total + current });
    total = 0;
    current = 0;
    last = null;
  };
  for (const t of tokens) {
    const month = MONTHS.findIndex((m) => t === m || t === `${m}ın` || t === `${m}ta` || t === `${m}da`);
    if (/^\d+$/.test(t)) {
      flush();
      out.push({ n: Number(t) });
    } else if (month >= 0) {
      flush();
      out.push({ month: month + 1 });
    } else if (t in UNITS) {
      if (last === "unit") flush();
      current += UNITS[t];
      last = "unit";
    } else if (t in TENS) {
      if (last === "unit" || last === "ten") flush();
      current += TENS[t];
      last = "ten";
    } else if (t === "yüz") {
      current = (current || 1) * 100;
      last = "yüz";
    } else if (t === "bin") {
      total = (current || 1) * 1000;
      current = 0;
      last = "bin";
    } else {
      flush();
    }
  }
  flush();
  return out;
}

/** Gün-ay-yıl sırasındaki söylenişi YYYY-AA-GG yapar. Emin olunamazsa null (deneme sayılmaz). */
export function parseSpokenDate(text: string): string | null {
  const iso = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let day: number, month: number, year: number;
  if (iso) {
    [year, month, day] = iso.slice(1).map(Number);
  } else {
    const parts = numbersOf(text);
    // "iki | on bir bin dokuz yüz yetmiş beş": ay ile yıl birleşir (11975) → 11 ve 1975.
    const tail = parts[1];
    if (parts.length === 2 && tail && "n" in tail && tail.n >= 2900 && tail.n % 1000 >= 900) {
      parts.splice(1, 1, { n: Math.floor(tail.n / 1000) }, { n: 1000 + (tail.n % 1000) });
    }
    if (parts.length !== 3) return null;
    const [a, b, c] = parts;
    if (!("n" in a) || !("n" in c)) return null;
    day = a.n;
    month = "month" in b ? b.month : b.n;
    year = c.n;
  }
  // Yalnızca iki haneli yıl söylendiyse kart sahibi yetişkindir: 00-08 → 2000'ler, gerisi 1900'ler.
  if (year < 100) year += year <= 8 ? 2000 : 1900;
  if (year < 1900 || year > 2026 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null;
  return date.toISOString().slice(0, 10);
}

const YES = /(^|[^\p{L}])(evet|olur|tamam|tamamdır|onaylıyorum|uygun|uygundur|aynen|planlayın|planla|planlayalım|kabul|elbette|tabii|tabi|doğru|iyi olur)(?=$|[^\p{L}])/u;
const NOT_YES =
  /(^|[^\p{L}])(hayır|yok|yo|değil|olmaz|istemiyorum|istemem|vazgeçtim|iptal|pardon|aslında|ama|fakat|yerine|dur|durun|bekle|bekleyin|bir dakika|bir saniye|emin değilim|bilmiyorum|belki|sanırım|galiba|başka|acaba|yanlış|uymaz|uymuyor|uygun olmaz|mi|mı|mu|mü|misiniz|mısınız|musunuz|müsünüz|nasıl|ne zaman|neden|kim)(?=$|[^\p{L}])/u;
const DAY = /(^|[^\p{L}])(pazartesi|salı|çarşamba|perşembe|cumartesi|cuma|pazar|yarın|bugün|sabah|öğleden sonra|öğleden önce|akşam)/gu;

/**
 * Tekliften sonraki TÜM müşteri turlarına bakar. Açık bir evet gerekir; soru, düzeltme, ret
 * ya da teklifte olmayan bir gün/zaman varsa onay sayılmaz. Şüphede "other": yeniden sormak ucuzdur.
 */
export function classifyReply(texts: string[], proposal = ""): "affirmative" | "other" {
  const text = normalize(texts.join(" "));
  if (!text || text.includes("?") || NOT_YES.test(text)) return "other";
  const offered = normalize(proposal);
  for (const m of text.matchAll(DAY)) if (!offered.includes(m[2])) return "other";
  return YES.test(text) ? "affirmative" : "other";
}

const TZ = "Europe/Istanbul";
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, ...o }).format(new Date(iso));

const HOURS = ["on iki", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on", "on bir"];
const spokenHour = (iso: string) => {
  const [h, m] = fmt(iso, { hour: "2-digit", minute: "2-digit", hour12: false }).split(":").map(Number);
  return { h, text: HOURS[h % 12] + (m === 30 ? " buçuk" : m ? ` ${m}` : "") };
};

/** "4 Aralık Cuma, öğleden sonra iki ile altı arasında" */
export function spokenWindow(startsAt: string, endsAt: string): string {
  const start = spokenHour(startsAt);
  const part = start.h < 12 ? "sabah" : start.h < 18 ? "öğleden sonra" : "akşam";
  return `${fmt(startsAt, { day: "numeric", month: "long", weekday: "long" })}, ${part} ${start.text} ile ${spokenHour(endsAt).text} arasında`;
}

/** Ekran için: "4 Ara Cum 14:00–18:00" */
export const shortWindow = (startsAt: string, endsAt: string) =>
  `${fmt(startsAt, { day: "numeric", month: "short", weekday: "short" })} ${fmt(startsAt, { hour: "2-digit", minute: "2-digit" })}–${fmt(endsAt, { hour: "2-digit", minute: "2-digit" })}`;

export const dateTime = (iso: string) => fmt(iso, { day: "numeric", month: "long", weekday: "long", hour: "2-digit", minute: "2-digit" });

/** "YYYY-MM-DDTHH:MM" İstanbul yerel saatidir (2016'dan beri sabit +03). */
export const localToIso = (local: string | null | undefined) =>
  local && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local) ? `${local.slice(0, 16)}:00+03:00` : null;

/** "ev adresiniz" / "iş yeri adresiniz" */
export const locationPhrase = (type: string) => `kayıtlı ${type.toLocaleLowerCase("tr")} adresiniz`;
