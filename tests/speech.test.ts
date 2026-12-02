import { describe, expect, it } from "vitest";
import { classifyReply, parseSpokenDate, spokenWindow } from "@/lib/speech";

describe("Türkçe söylenen doğum tarihi", () => {
  it.each([
    ["on dört mart bin dokuz yüz seksen sekiz", "1988-03-14"],
    ["ondört mart bindokuzyüzseksensekiz", "1988-03-14"],
    ["14.03.1988", "1988-03-14"],
    ["14 Mart 1988", "1988-03-14"],
    ["iki on bir bin dokuz yüz yetmiş beş", "1975-11-02"],
    ["14 mart seksen sekiz", "1988-03-14"],
    ["1988-03-14", "1988-03-14"],
    ["beş nisan bin dokuz yüz doksan dokuz", "1999-04-05"],
  ])("%s", (text, iso) => expect(parseSpokenDate(text)).toBe(iso));
  it.each(["seksen sekiz mart", "bilmiyorum", "31 şubat 1990", "on dört mart", ""])("belirsiz: %s", (text) =>
    expect(parseSpokenDate(text)).toBeNull(),
  );
});

describe("müşteri onayı", () => {
  const p = spokenWindow("2026-12-04T11:00:00Z", "2026-12-04T15:00:00Z");
  it("aralığı konuşma diliyle söyler", () => expect(p).toBe("4 Aralık Cuma, öğleden sonra iki ile altı arasında"));
  it.each(["Evet.", "evet uygun", "Tamam, olur", "evet cuma öğleden sonra olur"])("onay: %s", (t) => expect(classifyReply([t], p)).toBe("affirmative"));
  it.each(["Hayır", "Evet ama perşembe olsun", "Perşembe… pardon, cuma", "olur mu", "Eşim alabilir mi?", "evet perşembe", "tam üçte gelir mi", "hmm", "uygun değil"])(
    "onay değil: %s",
    (t) => expect(classifyReply([t], p)).toBe("other"),
  );
  it("arada soru varsa sonraki evet tek başına yetmez", () => expect(classifyReply(["eşim alabilir mi", "tamam"], p)).toBe("other"));
});
