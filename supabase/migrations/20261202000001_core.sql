-- Kart teslimat servisi: veri, kurallar ve atomik işlemler.
-- API rollerine (anon, authenticated) hiçbir yetki verilmez. Uygulama yalnızca sunucudan
-- service_role ile erişir; doğum tarihi ayrı, API'ye açılmayan bir şemadadır.

create schema if not exists private;
revoke all on schema private from public;

-- ── Yapılandırma ───────────────────────────────────────────────────────────
create table public.campaigns (
  id text primary key,
  name text not null,
  week_start date not null,
  week_end date not null check (week_end >= week_start),
  require_cardholder boolean not null default true,
  require_id_check boolean not null default true
);

create table public.policy (
  singleton boolean primary key default true check (singleton),
  campaign_id text not null references public.campaigns,
  demo_now timestamptz not null,                  -- senaryo saati; yalnızca betiklerle değişir
  timezone text not null default 'Europe/Istanbul',
  max_verify_failures int not null default 2,
  max_call_attempts int not null default 2,       -- cevapsızlıkta en fazla toplam arama
  retry_after interval not null default '3 hours',
  business_open time not null default '09:00',
  business_close time not null default '18:00',
  session_ttl interval not null default '20 minutes'
);

-- ── Müşteri ve vaka ────────────────────────────────────────────────────────
create table public.customers (
  id text primary key,
  full_name text not null,
  phone text not null
);
create table private.customer_identity (
  customer_id text primary key references public.customers on delete cascade,
  date_of_birth date not null
);

create table public.delivery_cases (
  id text primary key,
  campaign_id text not null references public.campaigns,
  customer_id text not null references public.customers,
  product text not null,
  district text not null,
  location_type text not null,
  status text not null default 'open'
    check (status in ('open','reserved','callback','follow_up','review','closed','delivered')),
  status_reason text,
  callback_at timestamptz,
  capacity_call_permission boolean,               -- null: sorulmadı
  call_attempts int not null default 0,
  last_attempt_at timestamptz,
  verify_failures int not null default 0,
  verification_locked boolean not null default false
);
create table public.delivery_attempts (
  id bigint generated always as identity primary key,
  case_id text not null references public.delivery_cases on delete cascade,
  attempted_at timestamptz not null,
  result text not null,
  reason text
);

-- ── Kurye kapasitesi ───────────────────────────────────────────────────────
create table public.couriers (id text primary key, name text not null);
create table public.slots (
  id text primary key,
  campaign_id text not null references public.campaigns,
  courier_id text not null references public.couriers,
  district text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  capacity int not null check (capacity between 0 and 50)
);
create index on public.slots (district, starts_at);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  case_id text not null references public.delivery_cases,
  slot_id text not null references public.slots,
  status text not null default 'active' check (status in ('active','out_for_delivery','failed','delivered')),
  source text not null check (source in ('studio','harness','demo_setup')),
  idempotency_key text not null unique,
  booked_at timestamptz not null                  -- senaryo saati
);
-- Gönderi başına tek etkin rezervasyon. Başarısız teslimat geçmişte kalır ve yeri geri açmaz.
create unique index one_live_reservation on public.reservations (case_id) where status <> 'failed';
create index on public.reservations (slot_id);

create table public.courier_events (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations on delete cascade,
  courier_id text not null references public.couriers,
  type text not null check (type in ('out_for_delivery','failed','delivered')),
  reason text,
  id_checked boolean,
  scenario_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ── Ses oturumu ────────────────────────────────────────────────────────────
create table public.voice_sessions (
  id uuid primary key default gen_random_uuid(),
  case_id text not null references public.delivery_cases,
  studio_call_id uuid unique,
  channel text not null default 'studio' check (channel in ('studio','harness')),
  status text not null default 'active' check (status in ('active','ended')),
  verified_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create unique index one_active_session on public.voice_sessions (case_id) where status = 'active';

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.voice_sessions on delete cascade,
  slot_id text not null references public.slots,
  prepared_turn int not null,                     -- teklif hazırlandığındaki son müşteri turu
  status text not null default 'pending' check (status in ('pending','superseded','invalidated','confirmed')),
  created_at timestamptz not null default now()
);
create unique index one_pending_proposal on public.proposals (session_id) where status = 'pending';

-- Arındırılmış iz: araç adı, sonuç kodu, zaman, vaka. Konuşma metni ve doğum tarihi yazılmaz.
create table public.case_events (
  id bigint generated always as identity primary key,
  case_id text not null references public.delivery_cases on delete cascade,
  session_id uuid references public.voice_sessions,
  actor text not null check (actor in ('assistant','bank','courier','system')),
  name text not null,
  status text not null,
  scenario_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.case_events (case_id, id);

-- ── RLS ve yetkiler ────────────────────────────────────────────────────────
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname in ('public') loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;
alter table private.customer_identity enable row level security;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- ── Yardımcılar ────────────────────────────────────────────────────────────
create function private.now_() returns timestamptz language sql stable set search_path = '' as
$$ select demo_now from public.policy $$;

create function private.log(p_case text, p_session uuid, p_actor text, p_name text, p_status text)
returns void language sql set search_path = '' as
$$ insert into public.case_events (case_id, session_id, actor, name, status, scenario_at)
   values (p_case, p_session, p_actor, p_name, p_status, private.now_()) $$;

create function private.used(p_slot text) returns int language sql stable set search_path = '' as
$$ select count(*)::int from public.reservations where slot_id = p_slot $$;

-- Oturumu kilitler; süresi dolmuş ya da kapalıysa hata verir.
create function private.session_(p_session uuid) returns public.voice_sessions
language plpgsql set search_path = '' as $$
declare s public.voice_sessions;
begin
  select * into s from public.voice_sessions where id = p_session for update;
  if not found or s.status <> 'active' or s.expires_at < now() then
    raise exception 'session_inactive' using errcode = 'P0001';
  end if;
  return s;
end $$;

create function private.slot_json(s public.slots) returns jsonb language sql stable set search_path = '' as
$$ select jsonb_build_object('slot_id', s.id, 'district', s.district, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
     'capacity', s.capacity, 'remaining', s.capacity - private.used(s.id)) $$;

create function private.open_slots(p_case public.delivery_cases) returns jsonb
language sql stable set search_path = '' as $$
  -- Müşteriye birden çok aralık uyuyorsa çok yeri kalan öne gelir (dar aralık korunur), eşitlikte erken olan.
  select coalesce(jsonb_agg(private.slot_json(s) order by s.capacity - private.used(s.id) desc, s.starts_at), '[]'::jsonb)
  from public.slots s join public.campaigns c on c.id = s.campaign_id
  where s.campaign_id = p_case.campaign_id and s.district = p_case.district
    and s.starts_at > private.now_()
    and (s.starts_at at time zone (select timezone from public.policy))::date between c.week_start and c.week_end
    and s.capacity > private.used(s.id)
$$;

-- ── Oturum yaşam döngüsü (banka) ───────────────────────────────────────────
create function public.start_session(p_case text, p_channel text default 'studio') returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.delivery_cases; v uuid;
begin
  select * into c from public.delivery_cases where id = p_case for update;
  if not found then raise exception 'case_not_found'; end if;
  if c.status not in ('open','callback','follow_up') then raise exception 'case_not_callable'; end if;
  if c.verification_locked then raise exception 'verification_locked'; end if;
  update public.voice_sessions set status = 'ended' where case_id = p_case and status = 'active';
  insert into public.voice_sessions (case_id, channel, expires_at)
    values (p_case, p_channel, now() + (select session_ttl from public.policy)) returning id into v;
  perform private.log(p_case, v, 'bank', 'session_started', p_channel);
  return v;
end $$;

create function public.bind_session(p_session uuid, p_studio_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.voice_sessions set studio_call_id = p_studio_call
    where id = p_session and status = 'active' and studio_call_id is null;
  if not found then raise exception 'session_inactive'; end if;
end $$;

create function public.end_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_case text;
begin
  update public.voice_sessions set status = 'ended' where id = p_session and status = 'active' returning case_id into v_case;
  if found then
    update public.proposals set status = 'invalidated' where session_id = p_session and status = 'pending';
    perform private.log(v_case, p_session, 'bank', 'session_ended', 'ok');
  end if;
end $$;

create function public.reset_verification(p_case text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.delivery_cases set verify_failures = 0, verification_locked = false,
    status = case when status = 'review' and status_reason = 'verification_failed' then 'open' else status end,
    status_reason = case when status_reason = 'verification_failed' then null else status_reason end
  where id = p_case;
  if not found then raise exception 'case_not_found'; end if;
  perform private.log(p_case, null, 'bank', 'verification_reset', 'ok');
end $$;

-- ── Asistan araçları ───────────────────────────────────────────────────────
create function public.verify_identity(p_session uuid, p_date date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; c public.delivery_cases; ok boolean; v_max int;
begin
  s := private.session_(p_session);
  select * into c from public.delivery_cases where id = s.case_id for update;
  if c.verification_locked then
    perform private.log(c.id, s.id, 'assistant', 'verify_identity', 'stop');
    return jsonb_build_object('status', 'stop');
  end if;
  if s.verified_at is not null then return jsonb_build_object('status', 'matched'); end if;
  select exists (select 1 from private.customer_identity where customer_id = c.customer_id and date_of_birth = p_date) into ok;
  if ok then
    update public.voice_sessions set verified_at = now() where id = s.id;
    update public.delivery_cases set verify_failures = 0 where id = c.id;
    perform private.log(c.id, s.id, 'assistant', 'verify_identity', 'matched');
    return jsonb_build_object('status', 'matched');
  end if;
  select max_verify_failures into v_max from public.policy;
  update public.delivery_cases set verify_failures = verify_failures + 1,
    verification_locked = (verify_failures + 1 >= v_max),
    status = case when verify_failures + 1 >= v_max then 'review' else status end,
    status_reason = case when verify_failures + 1 >= v_max then 'verification_failed' else status_reason end
    where id = c.id returning * into c;
  perform private.log(c.id, s.id, 'assistant', 'verify_identity', case when c.verification_locked then 'stop' else 'retry' end);
  return jsonb_build_object('status', case when c.verification_locked then 'stop' else 'retry' end);
end $$;

create function public.delivery_context(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; c public.delivery_cases; camp public.campaigns; r record; v_open jsonb;
begin
  s := private.session_(p_session);
  if s.verified_at is null then
    perform private.log(s.case_id, s.id, 'assistant', 'get_delivery_options', 'not_verified');
    return jsonb_build_object('status', 'not_verified');
  end if;
  select * into c from public.delivery_cases where id = s.case_id;
  select * into camp from public.campaigns where id = c.campaign_id;
  select res.id, res.status, sl.starts_at, sl.ends_at into r
    from public.reservations res join public.slots sl on sl.id = res.slot_id
    where res.case_id = c.id and res.status <> 'failed';
  v_open := case when r.id is null then private.open_slots(c) else '[]'::jsonb end;
  perform private.log(c.id, s.id, 'assistant', 'get_delivery_options',
    case when r.id is not null then 'already_reserved' when jsonb_array_length(v_open) = 0 then 'no_capacity' else 'ok' end);
  return jsonb_build_object(
    'status', case when r.id is not null then 'already_reserved' when jsonb_array_length(v_open) = 0 then 'no_capacity' else 'ok' end,
    'product', c.product, 'district', c.district, 'location_type', c.location_type,
    'last_failed_at', (select max(attempted_at) from public.delivery_attempts where case_id = c.id and result = 'failed'),
    'require_cardholder', camp.require_cardholder, 'require_id_check', camp.require_id_check,
    'reservation', case when r.id is null then null else jsonb_build_object('starts_at', r.starts_at, 'ends_at', r.ends_at) end,
    'slots', v_open);
end $$;

create function public.prepare_delivery(p_session uuid, p_slot text, p_turn int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; c public.delivery_cases; v_open jsonb; v_slot jsonb; v_id uuid;
begin
  s := private.session_(p_session);
  if s.verified_at is null then
    perform private.log(s.case_id, s.id, 'assistant', 'prepare_delivery', 'not_verified');
    return jsonb_build_object('status', 'not_verified');
  end if;
  select * into c from public.delivery_cases where id = s.case_id;
  update public.proposals set status = 'superseded' where session_id = s.id and status = 'pending';
  if exists (select 1 from public.reservations where case_id = c.id and status <> 'failed') then
    return jsonb_build_object('status', 'already_reserved');
  end if;
  v_open := private.open_slots(c);
  select e into v_slot from jsonb_array_elements(v_open) e where e->>'slot_id' = p_slot;
  if v_slot is null then
    perform private.log(c.id, s.id, 'assistant', 'prepare_delivery', 'slot_unavailable');
    return jsonb_build_object('status', 'slot_unavailable', 'slots', v_open);
  end if;
  insert into public.proposals (session_id, slot_id, prepared_turn) values (s.id, p_slot, p_turn) returning id into v_id;
  perform private.log(c.id, s.id, 'assistant', 'prepare_delivery', 'proposed');
  return jsonb_build_object('status', 'proposed', 'proposal_id', v_id, 'slot', v_slot, 'location_type', c.location_type);
end $$;

-- Müşteri turu kapısı: onay, tekliften SONRAKİ bir müşteri turuna dayanmalı (p_reply sunucuda
-- sınıflandırılır: affirmative | other). Tek işlemde yer sayımı, rezervasyon ve vaka durumu.
create function public.confirm_delivery(p_session uuid, p_proposal uuid, p_turn int, p_reply text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; c public.delivery_cases; p public.proposals; sl public.slots; v_res uuid; v_open jsonb;
begin
  s := private.session_(p_session);
  if s.verified_at is null then
    perform private.log(s.case_id, s.id, 'assistant', 'confirm_delivery', 'not_verified');
    return jsonb_build_object('status', 'not_verified');
  end if;
  select * into p from public.proposals where id = p_proposal and session_id = s.id for update;
  if not found then return jsonb_build_object('status', 'proposal_invalid'); end if;

  -- Yinelenen istek: ilk sonuç aynen döner.
  select id into v_res from public.reservations where idempotency_key = p.id::text;
  if v_res is not null then
    select * into sl from public.slots where id = p.slot_id;
    return jsonb_build_object('status', 'booked', 'reservation_id', v_res, 'replayed', true, 'slot', private.slot_json(sl));
  end if;
  if p.status <> 'pending' then
    perform private.log(s.case_id, s.id, 'assistant', 'confirm_delivery', 'proposal_invalid');
    return jsonb_build_object('status', 'proposal_invalid');
  end if;
  if p_turn <= p.prepared_turn then
    perform private.log(s.case_id, s.id, 'assistant', 'confirm_delivery', 'awaiting_customer');
    return jsonb_build_object('status', 'awaiting_customer');
  end if;
  if p_reply is distinct from 'affirmative' then
    update public.proposals set status = 'invalidated' where id = p.id;
    perform private.log(s.case_id, s.id, 'assistant', 'confirm_delivery', 'not_affirmed');
    return jsonb_build_object('status', 'not_affirmed');
  end if;

  select * into sl from public.slots where id = p.slot_id for update;       -- yarış burada sıraya girer
  select * into c from public.delivery_cases where id = s.case_id for update;
  if exists (select 1 from public.reservations where case_id = c.id and status <> 'failed') then
    update public.proposals set status = 'invalidated' where id = p.id;
    return jsonb_build_object('status', 'already_reserved');
  end if;
  v_open := private.open_slots(c);
  if not exists (select 1 from jsonb_array_elements(v_open) e where e->>'slot_id' = p.slot_id) then
    update public.proposals set status = 'invalidated' where id = p.id;
    perform private.log(c.id, s.id, 'assistant', 'confirm_delivery', 'slot_unavailable');
    return jsonb_build_object('status', 'slot_unavailable', 'slots', v_open);
  end if;
  insert into public.reservations (case_id, slot_id, source, idempotency_key, booked_at)
    values (c.id, sl.id, s.channel, p.id::text, private.now_()) returning id into v_res;
  update public.proposals set status = 'confirmed' where id = p.id;
  update public.delivery_cases set status = 'reserved', status_reason = null, callback_at = null where id = c.id;
  perform private.log(c.id, s.id, 'assistant', 'confirm_delivery', 'booked');
  return jsonb_build_object('status', 'booked', 'reservation_id', v_res, 'replayed', false, 'slot', private.slot_json(sl));
end $$;

-- Zaman aşımından sonra asistan sonucu buradan öğrenir.
create function public.booking_status(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; sl public.slots;
begin
  s := private.session_(p_session);
  if s.verified_at is null then return jsonb_build_object('status', 'not_verified'); end if;
  select x.* into sl from public.reservations r join public.slots x on x.id = r.slot_id where r.case_id = s.case_id and r.status <> 'failed';
  if not found then return jsonb_build_object('status', 'not_booked'); end if;
  return jsonb_build_object('status', 'booked', 'slot', private.slot_json(sl));
end $$;

create function public.record_outcome(p_session uuid, p_reason text, p_callback_at timestamptz default null, p_permission boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.voice_sessions; pol public.policy; camp public.campaigns; v_local timestamp; v_status text;
begin
  s := private.session_(p_session);
  if p_reason not in ('wrong_person','verification_declined','callback_requested','declined_delivery','address_review',
                      'no_capacity','slot_mismatch','delivery_discrepancy') then
    raise exception 'invalid_reason';
  end if;
  -- Güvenli çıkışlar doğrulama istemez; gerisi ister.
  if s.verified_at is null and p_reason not in ('wrong_person','verification_declined','callback_requested') then
    perform private.log(s.case_id, s.id, 'assistant', 'record_outcome', 'not_verified');
    return jsonb_build_object('status', 'not_verified');
  end if;
  select * into pol from public.policy;
  if p_reason = 'callback_requested' then
    select * into camp from public.campaigns where id = pol.campaign_id;
    v_local := p_callback_at at time zone pol.timezone;
    if p_callback_at is null or p_callback_at <= pol.demo_now or v_local::date > camp.week_end
       or v_local::time < pol.business_open or v_local::time >= pol.business_close then
      perform private.log(s.case_id, s.id, 'assistant', 'record_outcome', 'invalid_callback_time');
      return jsonb_build_object('status', 'invalid_callback_time');
    end if;
  end if;
  if p_reason = 'no_capacity' then
    if p_permission is null then return jsonb_build_object('status', 'permission_required'); end if;
    if jsonb_array_length(private.open_slots((select c from public.delivery_cases c where c.id = s.case_id))) > 0 then
      return jsonb_build_object('status', 'capacity_available');
    end if;
  end if;
  v_status := case p_reason when 'callback_requested' then 'callback'
                            when 'no_capacity' then 'follow_up' when 'slot_mismatch' then 'follow_up'
                            when 'declined_delivery' then 'closed' else 'review' end;
  -- Rezervasyonu olan vakada yalnızca inceleme notu düşülür; rezervasyon korunur.
  update public.delivery_cases set
    status = case when status in ('reserved','delivered') then status else v_status end,
    status_reason = p_reason,
    callback_at = case when p_reason = 'callback_requested' then p_callback_at else null end,
    capacity_call_permission = case when p_reason in ('no_capacity','slot_mismatch') then p_permission else capacity_call_permission end
    where id = s.case_id;
  update public.proposals set status = 'invalidated' where session_id = s.id and status = 'pending';
  perform private.log(s.case_id, s.id, 'assistant', 'record_outcome', p_reason);
  return jsonb_build_object('status', 'recorded', 'reason', p_reason);
end $$;

-- "Cevap yok" yalnızca aramayı yürüten banka tarafından yazılır; asistan aracı değildir.
create function public.record_no_answer(p_case text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.delivery_cases; pol public.policy;
begin
  select * into pol from public.policy;
  update public.delivery_cases set call_attempts = call_attempts + 1, last_attempt_at = pol.demo_now
    where id = p_case and status in ('open','callback','follow_up') returning * into c;
  if not found then raise exception 'case_not_callable'; end if;
  if c.call_attempts >= pol.max_call_attempts then
    update public.delivery_cases set status = 'review', status_reason = 'no_answer', callback_at = null where id = p_case;
  end if;
  update public.voice_sessions set status = 'ended' where case_id = p_case and status = 'active';
  perform private.log(p_case, null, 'bank', 'no_answer', c.call_attempts::text);
end $$;

-- ── Kurye ──────────────────────────────────────────────────────────────────
create function public.courier_set_capacity(p_courier text, p_slot text, p_capacity int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sl public.slots;
begin
  select * into sl from public.slots where id = p_slot and courier_id = p_courier for update;
  if not found then raise exception 'slot_not_found'; end if;
  if p_capacity < private.used(p_slot) then return jsonb_build_object('status', 'below_commitments', 'used', private.used(p_slot)); end if;
  if p_capacity > 50 then return jsonb_build_object('status', 'invalid'); end if;
  if sl.starts_at <= private.now_() then return jsonb_build_object('status', 'window_started'); end if;
  update public.slots set capacity = p_capacity where id = p_slot;
  return jsonb_build_object('status', 'ok');
end $$;

create function public.courier_report(p_courier text, p_reservation uuid, p_type text, p_reason text, p_id_checked boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select res.*, sl.courier_id, sl.starts_at into r from public.reservations res join public.slots sl on sl.id = res.slot_id
    where res.id = p_reservation and sl.courier_id = p_courier for update of res;
  if not found then raise exception 'reservation_not_found'; end if;
  if r.status in ('failed','delivered') then return jsonb_build_object('status', 'already_final'); end if;
  if (r.starts_at at time zone 'Europe/Istanbul')::date > (private.now_() at time zone 'Europe/Istanbul')::date then
    return jsonb_build_object('status', 'too_early');
  end if;
  if p_type = 'out_for_delivery' and r.status <> 'active' then return jsonb_build_object('status', 'already_out'); end if;
  if p_type in ('failed','delivered') and r.status <> 'out_for_delivery' then return jsonb_build_object('status', 'not_out_yet'); end if;
  if p_type = 'delivered' and p_id_checked is not true then return jsonb_build_object('status', 'id_check_required'); end if;
  if p_type = 'failed' and (p_reason is null or p_reason not in ('not_at_address','id_missing','not_cardholder','refused','address_problem')) then
    return jsonb_build_object('status', 'reason_required');
  end if;
  update public.reservations set status = p_type where id = r.id;
  insert into public.courier_events (reservation_id, courier_id, type, reason, id_checked, scenario_at)
    values (r.id, p_courier, p_type, case when p_type = 'failed' then p_reason end, case when p_type = 'delivered' then true end, private.now_());
  if p_type = 'delivered' then
    update public.delivery_cases set status = 'delivered', status_reason = null where id = r.case_id;
  elsif p_type = 'failed' then
    insert into public.delivery_attempts (case_id, attempted_at, result, reason) values (r.case_id, private.now_(), 'failed', p_reason);
    update public.delivery_cases set status = 'review', status_reason = 'courier_failed' where id = r.case_id;
  end if;
  perform private.log(r.case_id, null, 'courier', 'courier_' || p_type, coalesce(case when p_type = 'failed' then p_reason end, 'ok'));
  return jsonb_build_object('status', 'ok');
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
