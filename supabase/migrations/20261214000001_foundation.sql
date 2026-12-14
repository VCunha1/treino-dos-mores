-- =============================================================================
-- TREINO DOS MORES — 0001 FUNDAÇÃO
-- Perfis, dados privados, preferências, casais, convites e funções de autorização.
-- Todas as funções SECURITY DEFINER usam search_path vazio e nomes qualificados.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Utilitário: updated_at automático
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- PROFILES — dados básicos visíveis ao próprio usuário e ao parceiro vinculado
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Dados físicos e limitações: SOMENTE o próprio usuário.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date check (birth_date is null or birth_date > date '1900-01-01'),
  sex text check (sex is null or sex in ('female', 'male', 'other', 'prefer_not_to_say')),
  height_cm numeric(5, 1) check (height_cm is null or height_cm between 50 and 260),
  weight_kg numeric(5, 1) check (weight_kg is null or weight_kg between 20 and 400),
  training_level text check (training_level is null or training_level in ('beginner', 'intermediate', 'advanced')),
  limitations text check (limitations is null or char_length(limitations) <= 2000),
  updated_at timestamptz not null default now()
);
create trigger profile_private_updated_at before update on public.profile_private
  for each row execute function public.set_updated_at();

-- Preferências de treino
create table public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  available_equipment text[] not null default '{}',
  preferred_weekdays smallint[] not null default '{}',
  session_duration_minutes smallint check (session_duration_minutes is null or session_duration_minutes between 10 and 300),
  default_rest_seconds smallint not null default 90 check (default_rest_seconds between 0 and 900),
  sound_enabled boolean not null default false,
  vibration_enabled boolean not null default true,
  training_goals text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- O que cada usuário compartilha com o parceiro (dados de treino; Cycle Sync é separado)
create table public.user_sharing_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  share_workout_activity boolean not null default true,
  share_progress_stats boolean not null default true,
  share_personal_records boolean not null default true,
  share_plans boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger user_sharing_preferences_updated_at before update on public.user_sharing_preferences
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- COUPLES
-- -----------------------------------------------------------------------------
create table public.couples (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references public.profiles (id) on delete set null,
  name text check (name is null or char_length(name) <= 80),
  status text not null default 'active' check (status in ('active', 'dissolved')),
  created_at timestamptz not null default now(),
  dissolved_at timestamptz
);

create table public.couple_members (
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'partner')),
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id),
  -- um usuário participa de no máximo um casal ativo
  constraint couple_members_one_couple_per_user unique (user_id)
);
create index couple_members_couple_idx on public.couple_members (couple_id);

-- Limite de 2 membros por casal (arquitetura de casal; isolamento por couple_id)
create or replace function public.enforce_couple_size()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.couples where id = new.couple_id for update;
  if (select count(*) from public.couple_members where couple_id = new.couple_id) >= 2 then
    raise exception 'Este casal já possui dois membros.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger couple_members_size before insert on public.couple_members
  for each row execute function public.enforce_couple_size();

create table public.couple_invitations (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null,
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index couple_invitations_couple_idx on public.couple_invitations (couple_id, status);

-- -----------------------------------------------------------------------------
-- FUNÇÕES DE AUTORIZAÇÃO (SECURITY DEFINER evita recursão de RLS)
-- -----------------------------------------------------------------------------
create or replace function public.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cm.couple_id
  from public.couple_members cm
  join public.couples c on c.id = cm.couple_id and c.status = 'active'
  where cm.user_id = auth.uid();
$$;

create or replace function public.my_partner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select other.user_id
  from public.couple_members me
  join public.couple_members other on other.couple_id = me.couple_id and other.user_id <> me.user_id
  join public.couples c on c.id = me.couple_id and c.status = 'active'
  where me.user_id = auth.uid();
$$;

-- target é o parceiro vinculado do usuário autenticado?
create or replace function public.is_partner(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target is not null
     and target <> auth.uid()
     and exists (
       select 1
       from public.couple_members me
       join public.couple_members other on other.couple_id = me.couple_id
       join public.couples c on c.id = me.couple_id and c.status = 'active'
       where me.user_id = auth.uid() and other.user_id = target
     );
$$;

-- O usuário autenticado é administrador do casal?
create or replace function public.is_couple_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.couple_members
    where user_id = auth.uid() and role = 'admin'
  ) and public.my_couple_id() is not null;
$$;

-- Pode gerenciar PLANEJAMENTOS do usuário target? (ele próprio ou admin sobre a parceira)
-- Não concede acesso a dados de saúde, Cycle Sync ou observações privadas.
create or replace function public.can_manage_plans_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target = auth.uid()
      or (public.is_couple_admin() and public.is_partner(target));
$$;

-- O usuário target compartilha determinada categoria com o parceiro autenticado?
create or replace function public.user_shares(target uuid, category text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_partner(target) and coalesce((
    select case category
      when 'workout_activity' then s.share_workout_activity
      when 'progress_stats' then s.share_progress_stats
      when 'personal_records' then s.share_personal_records
      when 'plans' then s.share_plans
      else false
    end
    from public.user_sharing_preferences s where s.user_id = target
  ), false);
$$;

-- -----------------------------------------------------------------------------
-- Novo usuário: cria perfil e preferências padrão
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80));
  insert into public.profile_private (user_id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.user_sharing_preferences (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- RPCs DO VÍNCULO DO CASAL
-- -----------------------------------------------------------------------------
create or replace function public.generate_invite_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  bytes bytea := extensions.gen_random_bytes(8);
begin
  for i in 0..7 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return result;
end;
$$;

create or replace function public.create_couple_invitation(p_valid_hours integer default 72)
returns public.couple_invitations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid;
  v_role text;
  v_count int;
  v_inv public.couple_invitations;
begin
  if v_uid is null then raise exception 'Não autenticado.' using errcode = '42501'; end if;
  if p_valid_hours is null or p_valid_hours < 1 or p_valid_hours > 336 then
    raise exception 'Validade inválida (1 a 336 horas).' using errcode = '22023';
  end if;

  select cm.couple_id, cm.role into v_couple, v_role
  from public.couple_members cm where cm.user_id = v_uid;

  if v_couple is null then
    insert into public.couples (admin_user_id) values (v_uid) returning id into v_couple;
    insert into public.couple_members (couple_id, user_id, role) values (v_couple, v_uid, 'admin');
  elsif v_role <> 'admin' then
    raise exception 'Apenas o administrador do casal pode criar convites.' using errcode = '42501';
  end if;

  select count(*) into v_count from public.couple_members where couple_id = v_couple;
  if v_count >= 2 then
    raise exception 'O casal já está completo.' using errcode = 'P0001';
  end if;

  -- só um convite pendente por vez
  update public.couple_invitations set status = 'revoked', revoked_at = now()
  where couple_id = v_couple and status = 'pending';

  insert into public.couple_invitations (couple_id, inviter_id, code, expires_at)
  values (v_couple, v_uid, public.generate_invite_code(), now() + make_interval(hours => p_valid_hours))
  returning * into v_inv;
  return v_inv;
end;
$$;

-- Pré-visualização do convite (nome de quem convidou), sem expor outros dados
create or replace function public.preview_couple_invitation(p_code text)
returns table (inviter_name text, expires_at timestamptz, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name,
         i.expires_at,
         case when i.status = 'pending' and i.expires_at < now() then 'expired' else i.status end
  from public.couple_invitations i
  join public.profiles p on p.id = i.inviter_id
  where i.code = upper(trim(p_code)) and auth.uid() is not null;
$$;

create or replace function public.accept_couple_invitation(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.couple_invitations;
begin
  if v_uid is null then raise exception 'Não autenticado.' using errcode = '42501'; end if;

  select * into v_inv from public.couple_invitations
  where code = upper(trim(p_code)) for update;

  if v_inv.id is null then raise exception 'Convite não encontrado.' using errcode = 'P0002'; end if;
  if v_inv.status <> 'pending' then raise exception 'Este convite não está mais disponível.' using errcode = 'P0001'; end if;
  if v_inv.expires_at < now() then
    update public.couple_invitations set status = 'expired' where id = v_inv.id;
    raise exception 'Este convite expirou.' using errcode = 'P0001';
  end if;
  if v_inv.inviter_id = v_uid then raise exception 'Você não pode aceitar o próprio convite.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.couple_members where user_id = v_uid) then
    raise exception 'Você já está vinculado a um casal. Desfaça o vínculo atual primeiro.' using errcode = 'P0001';
  end if;

  insert into public.couple_members (couple_id, user_id, role) values (v_inv.couple_id, v_uid, 'partner');
  update public.couple_invitations
    set status = 'accepted', accepted_by = v_uid, accepted_at = now()
    where id = v_inv.id;
  return v_inv.couple_id;
end;
$$;

create or replace function public.revoke_couple_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.couple_invitations i
  set status = 'revoked', revoked_at = now()
  where i.id = p_invitation_id
    and i.status = 'pending'
    and exists (select 1 from public.couple_members cm
                where cm.couple_id = i.couple_id and cm.user_id = auth.uid() and cm.role = 'admin');
  if not found then
    raise exception 'Convite não encontrado ou sem permissão.' using errcode = '42501';
  end if;
end;
$$;

-- Desfaz o vínculo (qualquer membro). Planejamentos e históricos permanecem com seus donos.
create or replace function public.leave_couple()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_couple uuid;
begin
  select couple_id into v_couple from public.couple_members where user_id = auth.uid();
  if v_couple is null then raise exception 'Você não está vinculado a um casal.' using errcode = 'P0002'; end if;
  update public.couple_invitations set status = 'revoked', revoked_at = now()
    where couple_id = v_couple and status = 'pending';
  delete from public.couple_members where couple_id = v_couple;
  update public.couples set status = 'dissolved', dissolved_at = now() where id = v_couple;
end;
$$;

-- Transfere a administração para o parceiro (apenas o admin atual)
create or replace function public.transfer_couple_admin()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_couple uuid := public.my_couple_id();
  v_partner uuid := public.my_partner_id();
begin
  if not public.is_couple_admin() or v_partner is null then
    raise exception 'Apenas o administrador de um casal completo pode transferir a administração.' using errcode = '42501';
  end if;
  update public.couple_members set role = 'partner' where couple_id = v_couple and user_id = auth.uid();
  update public.couple_members set role = 'admin' where couple_id = v_couple and user_id = v_partner;
  update public.couples set admin_user_id = v_partner where id = v_couple;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.user_preferences enable row level security;
alter table public.user_sharing_preferences enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.couple_invitations enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_partner(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy profile_private_all on public.profile_private for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Preferências de treino: o admin pode LER as da parceira para montar o planejamento
-- (equipamentos/dias), mas só o dono altera.
create policy user_preferences_select on public.user_preferences for select to authenticated
  using (user_id = (select auth.uid()) or public.can_manage_plans_of(user_id));
create policy user_preferences_update on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy user_sharing_select on public.user_sharing_preferences for select to authenticated
  using (user_id = (select auth.uid()) or public.is_partner(user_id));
create policy user_sharing_update on public.user_sharing_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy couples_select on public.couples for select to authenticated
  using (id = public.my_couple_id());
create policy couple_members_select on public.couple_members for select to authenticated
  using (couple_id = public.my_couple_id());
create policy couple_invitations_select on public.couple_invitations for select to authenticated
  using (couple_id = public.my_couple_id());

-- Escrita em couples/members/invitations: somente via RPC (sem políticas de escrita).
revoke insert, update, delete on public.couples, public.couple_members, public.couple_invitations from anon, authenticated;
revoke insert, delete on public.profiles, public.profile_private, public.user_preferences, public.user_sharing_preferences from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant update (display_name, avatar_path, onboarding_completed) on public.profiles to authenticated;
revoke update on public.profile_private, public.user_preferences, public.user_sharing_preferences from anon;

-- Funções internas não expostas
revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_couple_size() from public, anon, authenticated;
revoke all on all functions in schema public from anon;
