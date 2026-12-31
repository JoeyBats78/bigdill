-- Family sharing for Big Dill. No accounts: each phone holds its own random key, and only hashes are stored here.
-- The tables have no policies and no grants, so the public API key can only call the functions below.
create table public.fam (id uuid primary key default gen_random_uuid(), rev bigint not null default 0, invite bytea unique, invite_until timestamptz, made timestamptz not null default now());
create table public.fam_phone (token bytea primary key, fam uuid not null references public.fam(id) on delete cascade, seen timestamptz not null default now());
create index fam_phone_fam on public.fam_phone(fam);
create table public.fam_item (fam uuid not null references public.fam(id) on delete cascade, k text not null, v text, rev bigint not null, primary key (fam, k));
create index fam_item_rev on public.fam_item(fam, rev);
alter table public.fam enable row level security; alter table public.fam_phone enable row level security; alter table public.fam_item enable row level security;
revoke all on public.fam, public.fam_phone, public.fam_item from anon, authenticated;

create function public.fam_new(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if length(coalesce(p_token, '')) not between 32 and 100 then return '{"error":"bad"}'; end if;
  if (select count(*) from public.fam) >= 200 then return '{"error":"full"}'; end if;
  insert into public.fam default values returning id into f;
  insert into public.fam_phone(token, fam) values (sha256(convert_to(p_token, 'UTF8')), f);
  return jsonb_build_object('ok', true);
end $$;

-- Makes a new invite, which ends the one before it. A null invite turns the link off.
create function public.fam_invite(p_token text, p_invite text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  select fam into f from public.fam_phone where token = sha256(convert_to(p_token, 'UTF8'));
  if f is null then return '{"error":"gone"}'; end if;
  if p_invite is not null and length(p_invite) not between 20 and 100 then return '{"error":"bad"}'; end if;
  update public.fam set invite = case when p_invite is null then null else sha256(convert_to(p_invite, 'UTF8')) end, invite_until = case when p_invite is null then null else now() + interval '7 days' end where id = f;
  return jsonb_build_object('ok', true);
end $$;

create function public.fam_join(p_invite text, p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if length(coalesce(p_token, '')) not between 32 and 100 then return '{"error":"bad"}'; end if;
  select id into f from public.fam where invite = sha256(convert_to(p_invite, 'UTF8')) and invite_until > now() for update;
  if f is null then return '{"error":"link"}'; end if;
  if (select count(*) from public.fam_phone where fam = f) >= 8 then return '{"error":"many"}'; end if;
  insert into public.fam_phone(token, fam) values (sha256(convert_to(p_token, 'UTF8')), f);
  return jsonb_build_object('ok', true);
end $$;

-- Saves this phone's changes, then returns everything changed since the last time it asked. A null v means deleted.
create function public.fam_sync(p_token text, p_since bigint, p_set jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; r bigint; h bytea := sha256(convert_to(p_token, 'UTF8')); n int := coalesce(jsonb_array_length(p_set), 0); d bigint; until timestamptz;
begin
  select fam into f from public.fam_phone where token = h;
  if f is null then return '{"error":"gone"}'; end if;
  select rev, invite_until into r, until from public.fam where id = f for update; -- one phone at a time, so no change is missed
  if n > 500 then return '{"error":"bad"}'; end if;
  if n > 0 then
    if exists (select 1 from jsonb_to_recordset(p_set) as x(k text, v text) where x.k is null or length(x.k) > 240 or length(x.v) > 300000) then return '{"error":"bad"}'; end if;
    r := r + 1;
    insert into public.fam_item(fam, k, v, rev) select distinct on (x.k) f, x.k, x.v, r from jsonb_to_recordset(p_set) as x(k text, v text)
      on conflict (fam, k) do update set v = excluded.v, rev = excluded.rev;
    select coalesce(sum(length(v)), 0) + count(*) * 200 into d from public.fam_item where fam = f;
    if d > 12000000 then raise exception 'family is full' using errcode = 'P0001'; end if;
    update public.fam set rev = r where id = f;
  end if;
  update public.fam_phone set seen = now() where token = h and seen < now() - interval '1 hour';
  return jsonb_build_object('rev', r, 'phones', (select count(*) from public.fam_phone where fam = f), 'link', coalesce(until > now(), false),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'v', v)) from public.fam_item where fam = f and rev > p_since), '[]'::jsonb));
end $$;

-- Takes every other phone out and ends the link.
create function public.fam_only(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; h bytea := sha256(convert_to(p_token, 'UTF8'));
begin
  select fam into f from public.fam_phone where token = h; if f is null then return '{"error":"gone"}'; end if;
  delete from public.fam_phone where fam = f and token <> h; update public.fam set invite = null, invite_until = null where id = f;
  return jsonb_build_object('ok', true);
end $$;

-- This phone stops sharing. The last one out deletes the shared copy.
create function public.fam_leave(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; h bytea := sha256(convert_to(p_token, 'UTF8'));
begin
  select fam into f from public.fam_phone where token = h; if f is null then return '{"ok":true}'; end if;
  perform 1 from public.fam where id = f for update; delete from public.fam_phone where token = h;
  if not exists (select 1 from public.fam_phone where fam = f) then delete from public.fam where id = f; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.fam_new(text), public.fam_invite(text, text), public.fam_join(text, text), public.fam_sync(text, bigint, jsonb), public.fam_only(text), public.fam_leave(text) from public, authenticated;
grant execute on function public.fam_new(text), public.fam_invite(text, text), public.fam_join(text, text), public.fam_sync(text, bigint, jsonb), public.fam_only(text), public.fam_leave(text) to anon;
