import { Suspense } from "react";
import { TopBar } from "@/components/chrome";
import { Loading } from "@/components/states";
import { requireCourier } from "@/lib/auth";
import { courierOverview } from "@/lib/data";
import { dateTime, shortWindow } from "@/lib/speech";
import { JobCard, SlotHeader } from "./client";

const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(iso));
const FINAL = ["delivered", "failed"];

/** Rol denetimi bekleme sınırının dışındadır: yetkisiz istek hiçbir içerik akmadan 307 alır. */
export default async function Page() {
  const courierId = await requireCourier();
  return <Suspense fallback={<Loading />}><Courier courierId={courierId} /></Suspense>;
}

async function Courier({ courierId }: { courierId: string }) {
  const { policy, name, slots, jobs } = await courierOverview(courierId);
  const count = (status: string) => jobs.filter((j) => j.status === status).length;
  return (
    <>
      <TopBar who={name} />
      <main className="courier">
        <div className="row between"><h1>{name}</h1><p>{dateTime(policy.demo_now)}</p></div>
        <dl className="tally" aria-label="Atama özeti">
          <div><dt>Bekleyen</dt><dd>{count("active")}</dd></div>
          <div><dt>Dağıtımda</dt><dd>{count("out_for_delivery")}</dd></div>
          <div><dt>Teslim edildi</dt><dd>{count("delivered")}</dd></div>
          <div><dt>Edilemedi</dt><dd>{count("failed")}</dd></div>
        </dl>
        <p className="small muted">Kart yalnızca kart sahibine, kimliği görülerek teslim edilir.</p>
        {slots.map((s) => {
          const mine = jobs.filter((j) => j.slot_id === s.id).sort((a, b) => Number(FINAL.includes(a.status)) - Number(FINAL.includes(b.status)) || a.name.localeCompare(b.name, "tr"));
          return (
            <section key={s.id} className="card slot" aria-labelledby={s.id}>
              <SlotHeader slotId={s.id} title={shortWindow(s.starts_at, s.ends_at)} district={s.district} capacity={s.capacity} used={s.used} started={Date.parse(s.starts_at) <= Date.parse(policy.demo_now)} />
              {mine.map((j) => <JobCard key={j.id} job={j} early={day(s.starts_at) > day(policy.demo_now)} />)}
              {!mine.length && <p className="muted">Bu aralıkta atanmış iş yok.</p>}
            </section>
          );
        })}
        {!slots.length && <p className="wait">Size atanmış teslimat aralığı yok.</p>}
      </main>
    </>
  );
}
