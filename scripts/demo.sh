#!/usr/bin/env bash
# Yalnızca YEREL vaka veritabanındaki demo verisi. Uzak adres kabul etmez.
set -euo pipefail
cd "$(dirname "$0")/.."
pg() { psql "postgresql://postgres:postgres@127.0.0.1:58722/postgres" -qX -v ON_ERROR_STOP=1 "$@"; }
case "${1:-}" in
  reset) pg -f supabase/seed.sql; echo "Demo verisi sıfırlandı: 8 vaka, 7 yer, 2 Aralık 10:00." ;;
  # Mehmet'i Kadıköy Perşembe yerine DEMO KURULUMU olarak yazar (ekranda böyle görünür).
  kadikoy) pg -c "insert into reservations (case_id, slot_id, source, idempotency_key, booked_at) select 'V-02','S-KAD-PER','demo_setup','demo-kadikoy', demo_now from policy on conflict do nothing;
    update delivery_cases set status='reserved' where id='V-02'"; echo "Mehmet Demir: Kadıköy Perşembe (demo kurulumu)." ;;
  # Saati teslimat gününe alır; kurye adımları yalnızca bundan sonra açılır.
  persembe) pg -c "update policy set demo_now='2026-12-03 09:30+03'"; echo "Demo saati: 3 Aralık Perşembe 09:30." ;;
  cuma) pg -c "update policy set demo_now='2026-12-04 14:15+03'"; echo "Demo saati: 4 Aralık Cuma 14:15." ;;
  *) echo "kullanım: demo.sh reset|kadikoy|persembe|cuma"; exit 1 ;;
esac
