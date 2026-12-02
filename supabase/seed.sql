-- Yalnızca sentetik fikstürler. Tekrarlanabilir: önce hepsini siler.
truncate public.case_events, public.courier_events, public.proposals, public.voice_sessions, public.reservations,
  public.slots, public.couriers, public.delivery_attempts, public.delivery_cases, private.customer_identity,
  public.customers, public.policy, public.campaigns restart identity cascade;

insert into public.campaigns (id, name, week_start, week_end) values ('2026-W49', 'Kredi kartı ilk gönderim', '2026-11-30', '2026-12-04');
-- Senaryo saati: 2 Aralık 2026 Çarşamba 10:00 (Europe/Istanbul)
insert into public.policy (campaign_id, demo_now) values ('2026-W49', '2026-12-02 10:00+03');

insert into public.customers (id, full_name, phone) values
  ('M1','Ayşe Kaya','0532 000 00 01'), ('M2','Mehmet Demir','0532 000 00 02'), ('M3','Zeynep Arslan','0532 000 00 03'),
  ('M4','Can Yıldız','0532 000 00 04'), ('M5','Elif Şahin','0532 000 00 05'), ('M6','Burak Çelik','0532 000 00 06'),
  ('M7','Selin Aydın','0532 000 00 07'), ('M8','Ali Öztürk','0532 000 00 08');
insert into private.customer_identity (customer_id, date_of_birth) values
  ('M1','1988-03-14'), ('M2','1975-11-02'), ('M3','1993-06-27'), ('M4','1981-01-09'),
  ('M5','1990-08-30'), ('M6','1969-12-18'), ('M7','1999-04-05'), ('M8','1984-07-21');

insert into public.delivery_cases (id, campaign_id, customer_id, product, district, location_type) values
  ('V-01','2026-W49','M1','kredi kartı','Kadıköy','Ev'), ('V-02','2026-W49','M2','kredi kartı','Kadıköy','İş yeri'),
  ('V-03','2026-W49','M3','kredi kartı','Kadıköy','Ev'), ('V-04','2026-W49','M4','kredi kartı','Ataşehir','Ev'),
  ('V-05','2026-W49','M5','kredi kartı','Ataşehir','İş yeri'), ('V-06','2026-W49','M6','kredi kartı','Şişli','Ev'),
  ('V-07','2026-W49','M7','kredi kartı','Şişli','Ev'), ('V-08','2026-W49','M8','kredi kartı','Beşiktaş','İş yeri');
-- Salı denemesinin saati bilinmiyor; hepsi aynı günle yazılır, sıralamayı etkilemez.
insert into public.delivery_attempts (case_id, attempted_at, result, reason)
  select id, '2026-12-01 12:00+03', 'failed', 'not_at_address' from public.delivery_cases;

-- VARSAYIM: kurye ataması brief'te yok, demo için kurgulandı.
insert into public.couriers (id, name) values ('kurye-1','Kurye 1'), ('kurye-2','Kurye 2');
insert into public.slots (id, campaign_id, courier_id, district, starts_at, ends_at, capacity) values
  ('S-KAD-PER','2026-W49','kurye-1','Kadıköy','2026-12-03 09:00+03','2026-12-03 13:00+03',1),
  ('S-KAD-CUM','2026-W49','kurye-1','Kadıköy','2026-12-04 14:00+03','2026-12-04 18:00+03',1),
  ('S-ATA-PER','2026-W49','kurye-1','Ataşehir','2026-12-03 14:00+03','2026-12-03 18:00+03',2),
  ('S-SIS-CUM','2026-W49','kurye-2','Şişli','2026-12-04 09:00+03','2026-12-04 13:00+03',2),
  ('S-BES-PER','2026-W49','kurye-2','Beşiktaş','2026-12-03 09:00+03','2026-12-03 13:00+03',1);
