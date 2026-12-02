"use client";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef } from "react";

const Pending = () => (useLinkStatus().pending ? <span className="spin" role="status" aria-label="Vaka açılıyor" /> : null);

export function CaseLink({ id, name, current }: { id: string; name: string; current?: boolean }) {
  return <Link href={`/banka?vaka=${id}`} scroll={false} aria-current={current ? "true" : undefined}>{name}<Pending /></Link>;
}

/** Dar ekranda ayrıntı kuyruğun altındadır: operatör vaka seçince oraya taşınır. Masaüstünde yan yana olduğu için odak kuyrukta kalır. */
export function CaseHeading({ id, name }: { id: string; name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const last = useRef(id);
  useEffect(() => {
    if (last.current === id) return;
    last.current = id;
    if (!matchMedia("(max-width: 1100px)").matches) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.closest(".case")?.scrollIntoView();
  }, [id]);
  return <h2 ref={ref} tabIndex={-1}>{name}</h2>;
}
