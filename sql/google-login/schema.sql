-- Google Identity Services. Keep verification material and bindings out of the Data API.
begin;
create schema if not exists google_signin;
revoke all on schema google_signin from public,anon,authenticated;
create table if not exists google_signin.keyset (
  singleton boolean primary key default true check (singleton),
  keys jsonb not null, expires_at timestamptz not null
);
create table if not exists google_signin.used_nonces (
  nonce text primary key, used_at timestamptz not null default now()
);
create table if not exists google_signin.identities (
  subject text primary key, user_id uuid unique not null references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now()
);
revoke all on all tables in schema google_signin from public,anon,authenticated;

create or replace function public.google_login_refresh(p_keys jsonb, p_expires timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_keys) <> 'array' or jsonb_array_length(p_keys) not between 1 and 20
    or p_expires <= now() or p_expires > now() + interval '24 hours' then
    raise exception 'Invalid Google keyset';
  end if;
  insert into google_signin.keyset as old (keys,expires_at) values(p_keys,p_expires)
    on conflict (singleton) do update set keys=excluded.keys, expires_at=excluded.expires_at
    where old.expires_at <= excluded.expires_at;
end $$;

create or replace function public.google_login_keys()
returns jsonb language sql stable security definer set search_path = '' as $$
  select keys from google_signin.keyset where expires_at > now();
$$;

-- Only the edge function can consume a verified Google nonce, once, before login.
create or replace function public.google_login_consume(p_nonce text,p_sub text,p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  account auth.users%rowtype;
begin
  if p_nonce !~ '^[a-f0-9]{64}$' or length(p_sub) not between 1 and 255 or p_email is null then return false; end if;
  select * into account from auth.users where lower(email)=lower(p_email) and deleted_at is null;
  if found and (account.email_confirmed_at is null or account.banned_until>now() or account.is_sso_user or account.is_anonymous) then
    return false;
  end if;
  if exists (select from google_signin.identities where
    (subject=p_sub and user_id is distinct from account.id) or
    (user_id=account.id and subject<>p_sub)) then return false; end if;
  delete from google_signin.used_nonces where used_at < now() - interval '20 minutes';
  insert into google_signin.used_nonces(nonce) values(p_nonce) on conflict do nothing;
  return found;
end $$;

create or replace function public.google_login_bind(p_sub text,p_user uuid,p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from auth.users where id=p_user and lower(email)=lower(p_email)
    and email_confirmed_at is not null and deleted_at is null and not is_anonymous and not is_sso_user
    and (banned_until is null or banned_until<=now())) then return false; end if;
  insert into google_signin.identities(subject,user_id) values(p_sub,p_user) on conflict do nothing;
  return exists(select from google_signin.identities where subject=p_sub and user_id=p_user);
end $$;

create or replace function public.google_login_linked()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select from google_signin.identities where user_id=auth.uid());
$$;

revoke all on function public.google_login_refresh(jsonb,timestamptz), public.google_login_keys(),
  public.google_login_consume(text,text,text), public.google_login_bind(text,uuid,text),
  public.google_login_linked() from public,anon,authenticated;
grant execute on function public.google_login_refresh(jsonb,timestamptz), public.google_login_keys(),
  public.google_login_consume(text,text,text), public.google_login_bind(text,uuid,text) to service_role;
grant execute on function public.google_login_linked() to authenticated;
notify pgrst, 'reload schema';
commit;
