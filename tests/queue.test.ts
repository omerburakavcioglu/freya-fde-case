import { describe, expect, it } from "vitest";
import { buildQueue, type CaseRow, type SlotView } from "@/lib/queue";

const now = "2026-12-02T07:00:00Z"; // Çarşamba 10:00 +03
const policy = { now, retryAfterMs: 3 * 3600_000 };
const slot = (id: string, district: string, starts_at: string, capacity: number, used = 0): SlotView => ({ id, district, courier_id: "k", starts_at, ends_at: starts_at, capacity, used });
const row = (id: string, district: string, extra: Partial<CaseRow> = {}): CaseRow => ({ id, district, status: "open", status_reason: null, callback_at: null, capacity_call_permission: null, call_attempts: 0, last_attempt_at: null, verification_locked: false, failed_at: "2026-12-01T09:00:00Z", ...extra });
const slots = [slot("a", "Kadıköy", "2026-12-03T06:00:00Z", 1), slot("b", "Şişli", "2026-12-04T06:00:00Z", 2)];

describe("iş kuyruğu", () => {
  it("vadesi gelen geri arama, sonra en erken kapanan aralık, sonra vaka no", () => {
    const q = buildQueue([row("V-3", "Şişli"), row("V-2", "Kadıköy"), row("V-1", "Kadıköy"), row("V-4", "Şişli", { status: "callback", callback_at: "2026-12-02T06:30:00Z" })], slots, policy);
    expect(q.map((c) => c.id)).toEqual(["V-4", "V-1", "V-2", "V-3"]);
  });
  it("dolu ilçe takibe düşer, izinli takip yer açılınca aranır, izinsiz aranmaz", () => {
    const full = [slot("a", "Kadıköy", "2026-12-03T06:00:00Z", 1, 1)];
    expect(buildQueue([row("V-1", "Kadıköy")], full, policy)[0].lane).toBe("takip");
    const yes = row("V-3", "Kadıköy", { status: "follow_up", status_reason: "no_capacity", capacity_call_permission: true });
    expect(buildQueue([yes], full, policy)[0]).toMatchObject({ lane: "bekle", callable: false });
    expect(buildQueue([yes], slots, policy)[0].lane).toBe("ara");
    expect(buildQueue([{ ...yes, capacity_call_permission: false }], slots, policy)[0]).toMatchObject({ lane: "takip", callable: false });
  });
  it("cevapsız arama bekler, süre dolunca ilk aramalardan sonra gelir", () => {
    const missed = row("V-1", "Kadıköy", { call_attempts: 1, last_attempt_at: now });
    expect(buildQueue([missed], slots, policy)[0].lane).toBe("bekle");
    const q = buildQueue([missed, row("V-9", "Şişli")], slots, { ...policy, now: "2026-12-02T10:30:00Z" });
    expect(q.map((c) => c.id)).toEqual(["V-9", "V-1"]);
  });
});
