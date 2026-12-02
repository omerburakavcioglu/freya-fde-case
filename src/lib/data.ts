import "server-only";
import { db } from "@/lib/db";
import { buildQueue, openSlots, type CaseRow, type SlotView } from "@/lib/queue";

const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};
type Row = Record<string, unknown>;

async function slotsWithUse(courierId?: string): Promise<SlotView[]> {
  let q = db().from("slots").select("id, district, courier_id, starts_at, ends_at, capacity, reservations(id)").order("starts_at").order("district");
  if (courierId) q = q.eq("courier_id", courierId);
  return (ok(await q) as (SlotView & { reservations: unknown[] })[]).map(({ reservations, ...s }) => ({ ...s, used: reservations.length }));
}
export async function policy() {
  return ok(await db().from("policy").select("demo_now, retry_after, max_call_attempts, campaigns(name, week_start, week_end)").single()) as unknown as {
    demo_now: string; retry_after: string; max_call_attempts: number; campaigns: { name: string; week_start: string; week_end: string };
  };
}
const ms = (interval: string) => { const [h, m] = interval.split(":").map(Number); return (h * 60 + m) * 60_000; };

export type BankCase = CaseRow & { name: string; phone: string; location_type: string; reservation: { status: string; source: string; starts_at: string; ends_at: string } | null };
export type CaseEvent = { id: number; case_id: string; actor: string; name: string; status: string; scenario_at: string; created_at: string };

export async function bankOverview() {
  const [p, slots, rawCases, events] = await Promise.all([
    policy(),
    slotsWithUse(),
    db().from("delivery_cases")
      .select("id, district, location_type, status, status_reason, callback_at, capacity_call_permission, call_attempts, last_attempt_at, verification_locked, customers(full_name, phone), delivery_attempts(attempted_at, result), reservations(status, source, slots(starts_at, ends_at))")
      .then(ok),
    db().from("case_events").select("id, case_id, actor, name, status, scenario_at, created_at").order("id", { ascending: false }).limit(300).then(ok),
  ]);
  const cases: BankCase[] = (rawCases as Row[]).map((c) => {
    const customer = c.customers as { full_name: string; phone: string };
    const failures = (c.delivery_attempts as { attempted_at: string; result: string }[]).filter((a) => a.result === "failed").map((a) => a.attempted_at).sort();
    const live = (c.reservations as { status: string; source: string; slots: { starts_at: string; ends_at: string } }[]).find((r) => r.status !== "failed");
    return { ...(c as unknown as CaseRow), location_type: String(c.location_type), name: customer.full_name, phone: customer.phone, failed_at: failures.at(-1) ?? null,
      reservation: live ? { status: live.status, source: live.source, ...live.slots } : null };
  });
  const queue = buildQueue(cases, slots, { now: p.demo_now, retryAfterMs: ms(p.retry_after) });
  const unresolved = cases.filter((c) => !["reserved", "delivered", "closed"].includes(c.status));
  const districts = [...new Set([...cases.map((c) => c.district), ...slots.map((s) => s.district)])].map((district) => {
    const demand = unresolved.filter((c) => c.district === district).length;
    const remaining = openSlots(slots, district, p.demo_now).reduce((n, s) => n + s.capacity - s.used, 0);
    return { district, demand, remaining, short: Math.max(0, demand - remaining), slots: slots.filter((s) => s.district === district) };
  }).sort((a, b) => b.short - a.short || b.demand - a.demand);
  return { policy: p, queue, districts, events: events as CaseEvent[], totals: { unresolved: unresolved.length, remaining: districts.reduce((n, d) => n + d.remaining, 0), short: districts.reduce((n, d) => n + d.short, 0) } };
}

export type Job = { id: string; status: string; slot_id: string; name: string; district: string; location_type: string; events: { type: string; reason: string | null; scenario_at: string }[] };

/** Kurye yalnızca kendi aralıklarını ve rezerve işlerini görür: telefon, doğum tarihi, banka kaydı yok. */
export async function courierOverview(courierId: string) {
  const [p, courier, slots] = await Promise.all([policy(), db().from("couriers").select("name").eq("id", courierId).single().then(ok), slotsWithUse(courierId)]);
  const ids = slots.map((s) => s.id);
  const rows = ok(await db().from("reservations").select("id, status, slot_id, delivery_cases(district, location_type, customers(full_name)), courier_events(type, reason, scenario_at)").in("slot_id", ids)) as Row[];
  const jobs: Job[] = rows.map((r) => {
    const c = r.delivery_cases as { district: string; location_type: string; customers: { full_name: string } };
    return { id: String(r.id), status: String(r.status), slot_id: String(r.slot_id), name: c.customers.full_name, district: c.district, location_type: c.location_type, events: r.courier_events as Job["events"] };
  });
  return { policy: p, name: (courier as { name: string }).name, slots, jobs };
}
