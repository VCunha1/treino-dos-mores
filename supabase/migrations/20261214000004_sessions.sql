-- =============================================================================
-- 0004 SESSÕES DE TREINO (INDIVIDUAL E CONJUNTO), SÉRIES, HISTÓRICO E RECORDES
-- Cada participante possui exercícios e séries próprios: dados nunca se misturam.
-- =============================================================================

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('individual', 'joint')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete set null,
  plan_id uuid references public.workout_plans (id) on delete set null,
  plan_day_id uuid references public.workout_plan_days (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'active' check (status in ('waiting', 'active', 'completed', 'cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  -- temporizador compartilhado opcional (sessão conjunta)
  shared_timer_duration_seconds integer check (shared_timer_duration_seconds is null or shared_timer_duration_seconds between 1 and 3600),
  shared_timer_ends_at timestamptz,
  shared_timer_paused_remaining_seconds integer check (shared_timer_paused_remaining_seconds is null or shared_timer_paused_remaining_seconds >= 0),
  shared_timer_updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_sessions_created_by_idx on public.workout_sessions (created_by, created_at desc);
create trigger workout_sessions_updated_at before update on public.workout_sessions
  for each row execute function public.set_updated_at();

create table public.workout_session_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_day_id uuid references public.workout_plan_days (id) on delete set null,
  status text not null default 'active' check (status in ('invited', 'active', 'finished', 'declined', 'left')),
  state text not null default 'waiting'
    check (state in ('waiting', 'executing', 'set_done', 'resting', 'exercise_done', 'finished')),
  current_exercise_id uuid,
  rest_duration_seconds integer check (rest_duration_seconds is null or rest_duration_seconds between 0 and 3600),
  rest_ends_at timestamptz,
  rest_paused_remaining_seconds integer check (rest_paused_remaining_seconds is null or rest_paused_remaining_seconds >= 0),
  joined_at timestamptz,
  finished_at timestamptz,
  total_volume_kg numeric(12, 2) not null default 0,
  total_sets integer not null default 0,
  total_reps integer not null default 0,
  duration_seconds integer,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, user_id)
);
-- Um único treino em andamento por pessoa
create unique index workout_session_participants_one_active_uidx
  on public.workout_session_participants (user_id) where status = 'active';
create index workout_session_participants_user_idx on public.workout_session_participants (user_id, created_at desc);
create trigger workout_session_participants_updated_at before update on public.workout_session_participants
  for each row execute function public.set_updated_at();

create table public.workout_session_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  participant_id uuid not null references public.workout_session_participants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  plan_exercise_id uuid references public.workout_plan_exercises (id) on delete set null,
  position smallint not null default 0,
  planned_sets smallint not null default 3 check (planned_sets between 1 and 20),
  planned_reps_min smallint not null default 8 check (planned_reps_min between 1 and 200),
  planned_reps_max smallint not null default 12 check (planned_reps_max between 1 and 200),
  planned_load_kg numeric(6, 2) check (planned_load_kg is null or planned_load_kg between 0 and 1000),
  rest_seconds smallint not null default 90 check (rest_seconds between 0 and 900),
  technique text not null default 'none',
  objective text,
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'skipped')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_session_exercises_session_idx on public.workout_session_exercises (session_id, participant_id, position);
create trigger workout_session_exercises_updated_at before update on public.workout_session_exercises
  for each row execute function public.set_updated_at();

alter table public.workout_session_participants
  add constraint workout_session_participants_current_fk
  foreign key (current_exercise_id) references public.workout_session_exercises (id) on delete set null;

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  session_exercise_id uuid not null references public.workout_session_exercises (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  set_number smallint not null check (set_number between 1 and 50),
  reps smallint check (reps is null or reps between 0 and 500),
  load_kg numeric(6, 2) check (load_kg is null or load_kg between 0 and 1000),
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- idempotência: reconexões refazem upsert na mesma série sem duplicar
  unique (session_exercise_id, set_number)
);
create index workout_sets_session_idx on public.workout_sets (session_id);
create index workout_sets_user_idx on public.workout_sets (user_id, created_at desc);
create trigger workout_sets_updated_at before update on public.workout_sets
  for each row execute function public.set_updated_at();

-- Observações pessoais da sessão: somente o próprio usuário
create table public.workout_session_private_notes (
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  content text not null default '' check (char_length(content) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create trigger workout_session_private_notes_updated_at before update on public.workout_session_private_notes
  for each row execute function public.set_updated_at();

create table public.shared_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  event_type text not null check (event_type in (
    'joined', 'left', 'exercise_started', 'set_completed', 'rest_started', 'rest_finished',
    'exercise_completed', 'exercise_skipped', 'shared_timer', 'cheer', 'finished')),
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) <= 4096),
  client_event_id uuid unique, -- idempotência
  created_at timestamptz not null default now()
);
create index shared_session_events_session_idx on public.shared_session_events (session_id, created_at);

-- Histórico agregado por exercício (um registro por pessoa/sessão/exercício)
create table public.exercise_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  performed_at timestamptz not null,
  total_sets integer not null,
  total_reps integer not null,
  total_volume_kg numeric(12, 2) not null,
  max_load_kg numeric(6, 2),
  best_set_reps integer,
  estimated_1rm_kg numeric(7, 2),
  unique (session_id, user_id, exercise_id)
);
create index exercise_history_user_exercise_idx on public.exercise_history (user_id, exercise_id, performed_at desc);
create index exercise_history_user_date_idx on public.exercise_history (user_id, performed_at desc);

create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  record_type text not null check (record_type in ('max_load', 'estimated_1rm', 'session_volume')),
  value numeric(12, 2) not null,
  reps integer,
  load_kg numeric(6, 2),
  session_id uuid references public.workout_sessions (id) on delete set null,
  is_baseline boolean not null default false, -- primeiro registro do exercício
  achieved_at timestamptz not null default now(),
  unique (session_id, user_id, exercise_id, record_type)
);
create index personal_records_user_idx on public.personal_records (user_id, exercise_id, record_type, value desc);

alter table public.activity_events
  add constraint activity_events_session_fk foreign key (session_id)
  references public.workout_sessions (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.is_session_participant(p_session_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workout_session_participants
    where session_id = p_session_id and user_id = auth.uid() and status <> 'declined'
  );
$$;

-- Carga sugerida: última carga máxima registrada pela PRÓPRIA pessoa no exercício
create or replace function public.last_load_for(p_user uuid, p_exercise uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select max_load_kg from public.exercise_history
  where user_id = p_user and exercise_id = p_exercise and max_load_kg is not null
  order by performed_at desc limit 1;
$$;

-- Copia a estrutura de um dia de plano para um participante.
-- A carga planejada só usa dados da própria pessoa (histórico próprio, ou carga
-- inicial se o plano for dela). Nunca herda carga de outra pessoa.
create or replace function public.copy_plan_day_to_participant(p_participant uuid, p_plan_day uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_part public.workout_session_participants;
  v_plan_owner uuid;
begin
  select * into v_part from public.workout_session_participants where id = p_participant;
  v_plan_owner := public.plan_day_owner(p_plan_day);

  insert into public.workout_session_exercises
    (session_id, participant_id, user_id, exercise_id, plan_exercise_id, position,
     planned_sets, planned_reps_min, planned_reps_max, planned_load_kg, rest_seconds, technique, objective, notes)
  select v_part.session_id, v_part.id, v_part.user_id, pe.exercise_id, pe.id, pe.position,
         pe.sets, pe.reps_min, pe.reps_max,
         coalesce(public.last_load_for(v_part.user_id, pe.exercise_id),
                  case when v_plan_owner = v_part.user_id then pe.initial_load_kg end),
         pe.rest_seconds, pe.technique, pe.objective, pe.notes
  from public.workout_plan_exercises pe
  where pe.plan_day_id = p_plan_day
  order by pe.position;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: iniciar treino individual
-- -----------------------------------------------------------------------------
create or replace function public.start_individual_session(p_plan_day_id uuid default null, p_title text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_day public.workout_plan_days;
  v_session uuid;
  v_part uuid;
  v_title text;
begin
  if v_uid is null then raise exception 'Não autenticado.' using errcode = '42501'; end if;
  if exists (select 1 from public.workout_session_participants where user_id = v_uid and status = 'active') then
    raise exception 'Você já tem um treino em andamento.' using errcode = 'P0001';
  end if;

  if p_plan_day_id is not null then
    select * into v_day from public.workout_plan_days where id = p_plan_day_id;
    v_owner := public.plan_day_owner(p_plan_day_id);
    if v_day.id is null or not public.can_view_plans_of(v_owner) then
      raise exception 'Dia de treino não encontrado.' using errcode = 'P0002';
    end if;
    v_title := coalesce(nullif(trim(p_title), ''),
      (select p.title from public.workout_plans p where p.id = v_day.plan_id) || ' — ' || v_day.name);
  else
    v_title := coalesce(nullif(trim(p_title), ''), 'Treino livre');
  end if;

  insert into public.workout_sessions (kind, created_by, couple_id, plan_id, plan_day_id, title, status, started_at)
  values ('individual', v_uid, public.my_couple_id(), v_day.plan_id, v_day.id, left(v_title, 120), 'active', now())
  returning id into v_session;

  insert into public.workout_session_participants (session_id, user_id, plan_day_id, status, state, joined_at, last_seen_at)
  values (v_session, v_uid, v_day.id, 'active', 'waiting', now(), now())
  returning id into v_part;

  if v_day.id is not null then
    perform public.copy_plan_day_to_participant(v_part, v_day.id);
  end if;

  perform public.emit_activity(v_uid, 'workout_started', v_session, jsonb_build_object('title', left(v_title, 120)));
  return v_session;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: criar sessão conjunta e convidar o parceiro
-- -----------------------------------------------------------------------------
create or replace function public.create_joint_session(p_plan_day_id uuid default null, p_title text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_partner uuid := public.my_partner_id();
  v_day public.workout_plan_days;
  v_session uuid;
  v_part uuid;
  v_title text;
  v_name text;
begin
  if v_uid is null then raise exception 'Não autenticado.' using errcode = '42501'; end if;
  if v_partner is null then raise exception 'Vincule sua conta ao seu par para treinar juntos.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.workout_session_participants where user_id = v_uid and status = 'active') then
    raise exception 'Você já tem um treino em andamento.' using errcode = 'P0001';
  end if;

  if p_plan_day_id is not null then
    select * into v_day from public.workout_plan_days where id = p_plan_day_id;
    if v_day.id is null or not public.can_view_plans_of(public.plan_day_owner(p_plan_day_id)) then
      raise exception 'Dia de treino não encontrado.' using errcode = 'P0002';
    end if;
    v_title := coalesce(nullif(trim(p_title), ''),
      'Treinar juntos — ' || (select p.title from public.workout_plans p where p.id = v_day.plan_id) || ' ' || v_day.name);
  else
    v_title := coalesce(nullif(trim(p_title), ''), 'Treinar juntos');
  end if;

  insert into public.workout_sessions (kind, created_by, couple_id, plan_id, plan_day_id, title, status, started_at)
  values ('joint', v_uid, public.my_couple_id(), v_day.plan_id, v_day.id, left(v_title, 120), 'waiting', now())
  returning id into v_session;

  insert into public.workout_session_participants (session_id, user_id, plan_day_id, status, state, joined_at, last_seen_at)
  values (v_session, v_uid, v_day.id, 'active', 'waiting', now(), now())
  returning id into v_part;
  if v_day.id is not null then
    perform public.copy_plan_day_to_participant(v_part, v_day.id);
  end if;

  insert into public.workout_session_participants (session_id, user_id, status, state)
  values (v_session, v_partner, 'invited', 'waiting');

  insert into public.shared_session_events (session_id, user_id, event_type) values (v_session, v_uid, 'joined');

  select coalesce(nullif(display_name, ''), 'Seu par') into v_name from public.profiles where id = v_uid;
  perform public.deliver_notification(
    v_partner, v_uid, 'joint_session_invites', 'joint_invite',
    v_name || ' convidou você para treinar juntos', left(v_title, 120),
    '/juntos/' || v_session, jsonb_build_object('session_id', v_session), 'joint_invite:' || v_session
  );
  perform public.emit_activity(v_uid, 'joint_session_created', v_session, jsonb_build_object('title', left(v_title, 120)));
  return v_session;
end;
$$;

-- RPC: aceitar sessão conjunta. Pode usar o mesmo dia de treino ou um dia próprio.
create or replace function public.join_joint_session(p_session_id uuid, p_plan_day_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.workout_sessions;
  v_part public.workout_session_participants;
  v_day uuid;
begin
  if v_uid is null then raise exception 'Não autenticado.' using errcode = '42501'; end if;
  select * into v_session from public.workout_sessions where id = p_session_id for update;
  select * into v_part from public.workout_session_participants where session_id = p_session_id and user_id = v_uid;
  if v_session.id is null or v_part.id is null then
    raise exception 'Sessão não encontrada.' using errcode = 'P0002';
  end if;
  if v_part.status = 'active' then return v_part.id; end if; -- idempotente
  if v_part.status <> 'invited' or v_session.status not in ('waiting', 'active') then
    raise exception 'Este convite não está mais disponível.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.workout_session_participants where user_id = v_uid and status = 'active') then
    raise exception 'Finalize seu treino em andamento antes de entrar nesta sessão.' using errcode = 'P0001';
  end if;

  if p_plan_day_id is not null then
    if not public.can_view_plans_of(public.plan_day_owner(p_plan_day_id)) then
      raise exception 'Dia de treino não encontrado.' using errcode = 'P0002';
    end if;
    v_day := p_plan_day_id;
  else
    -- mesmo treino escolhido pelo criador da sessão (estrutura compartilhada na sessão)
    v_day := v_session.plan_day_id;
  end if;

  update public.workout_session_participants
    set status = 'active', state = 'waiting', joined_at = now(), last_seen_at = now(), plan_day_id = v_day
    where id = v_part.id;
  if v_day is not null then
    perform public.copy_plan_day_to_participant(v_part.id, v_day);
  end if;

  update public.workout_sessions set status = 'active' where id = p_session_id and status = 'waiting';
  insert into public.shared_session_events (session_id, user_id, event_type) values (p_session_id, v_uid, 'joined');
  perform public.emit_activity(v_uid, 'joint_session_joined', p_session_id, '{}'::jsonb);
  return v_part.id;
end;
$$;

create or replace function public.decline_joint_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.workout_session_participants set status = 'declined'
  where session_id = p_session_id and user_id = auth.uid() and status = 'invited';
  if not found then raise exception 'Convite não encontrado.' using errcode = 'P0002'; end if;
  -- se o criador ainda estiver aguardando, a sessão segue como treino dele
  update public.workout_sessions set status = 'active' where id = p_session_id and status = 'waiting';
  insert into public.shared_session_events (session_id, user_id, event_type, payload)
  values (p_session_id, auth.uid(), 'left', '{"declined": true}'::jsonb);
end;
$$;

-- Adiciona um exercício à própria sessão em andamento
create or replace function public.add_session_exercise(p_session_id uuid, p_exercise_id uuid, p_sets smallint default 3)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_part public.workout_session_participants;
  v_id uuid;
  v_rest smallint;
begin
  select * into v_part from public.workout_session_participants
  where session_id = p_session_id and user_id = v_uid and status = 'active';
  if v_part.id is null then raise exception 'Sessão em andamento não encontrada.' using errcode = 'P0002'; end if;
  if not public.can_use_exercise(p_exercise_id) then raise exception 'Exercício não encontrado.' using errcode = 'P0002'; end if;
  select default_rest_seconds into v_rest from public.user_preferences where user_id = v_uid;

  insert into public.workout_session_exercises
    (session_id, participant_id, user_id, exercise_id, position, planned_sets, planned_load_kg, rest_seconds)
  values (p_session_id, v_part.id, v_uid, p_exercise_id,
          coalesce((select max(position) + 1 from public.workout_session_exercises where participant_id = v_part.id), 0),
          greatest(1, least(coalesce(p_sets, 3), 20)), public.last_load_for(v_uid, p_exercise_id), coalesce(v_rest, 90))
  returning id into v_id;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: finalizar participação (idempotente). Gera histórico individual e recordes.
-- -----------------------------------------------------------------------------
create or replace function public.finish_session_participation(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_part public.workout_session_participants;
  v_session public.workout_sessions;
  v_now timestamptz := now();
  v_ex record;
  v_prev numeric;
  v_records jsonb := '[]'::jsonb;
  v_totals record;
begin
  select * into v_part from public.workout_session_participants
  where session_id = p_session_id and user_id = v_uid for update;
  if v_part.id is null then raise exception 'Sessão não encontrada.' using errcode = 'P0002'; end if;
  select * into v_session from public.workout_sessions where id = p_session_id for update;

  if v_part.status = 'finished' then
    return jsonb_build_object('already_finished', true, 'participant_id', v_part.id);
  end if;
  if v_part.status <> 'active' then
    raise exception 'Esta participação não está em andamento.' using errcode = 'P0001';
  end if;

  -- Agregados por exercício considerando apenas séries concluídas da própria pessoa
  for v_ex in
    select se.exercise_id, e.name as exercise_name,
           count(*)::int as total_sets,
           coalesce(sum(s.reps), 0)::int as total_reps,
           coalesce(sum(coalesce(s.reps, 0) * coalesce(s.load_kg, 0)), 0) as volume,
           max(s.load_kg) as max_load,
           max(case when s.reps between 1 and 12 and s.load_kg > 0
                    then round(s.load_kg * (1 + s.reps / 30.0), 2) end) as e1rm,
           (array_agg(s.reps order by s.load_kg desc nulls last, s.reps desc nulls last))[1] as best_reps
    from public.workout_sets s
    join public.workout_session_exercises se on se.id = s.session_exercise_id
    join public.exercises e on e.id = se.exercise_id
    where s.session_id = p_session_id and s.user_id = v_uid and s.completed
    group by se.exercise_id, e.name
  loop
    insert into public.exercise_history
      (user_id, exercise_id, session_id, performed_at, total_sets, total_reps, total_volume_kg, max_load_kg, best_set_reps, estimated_1rm_kg)
    values (v_uid, v_ex.exercise_id, p_session_id, v_now, v_ex.total_sets, v_ex.total_reps, v_ex.volume, v_ex.max_load, v_ex.best_reps, v_ex.e1rm)
    on conflict (session_id, user_id, exercise_id) do update
      set total_sets = excluded.total_sets, total_reps = excluded.total_reps,
          total_volume_kg = excluded.total_volume_kg, max_load_kg = excluded.max_load_kg,
          best_set_reps = excluded.best_set_reps, estimated_1rm_kg = excluded.estimated_1rm_kg;

    -- Recorde de carga
    if v_ex.max_load is not null and v_ex.max_load > 0 then
      select max(value) into v_prev from public.personal_records
      where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'max_load';
      if v_prev is null or v_ex.max_load > v_prev then
        insert into public.personal_records (user_id, exercise_id, record_type, value, reps, load_kg, session_id, is_baseline, achieved_at)
        values (v_uid, v_ex.exercise_id, 'max_load', v_ex.max_load, v_ex.best_reps, v_ex.max_load, p_session_id, v_prev is null, v_now)
        on conflict do nothing;
        if v_prev is not null then
          v_records := v_records || jsonb_build_object('exercise_id', v_ex.exercise_id, 'exercise_name', v_ex.exercise_name,
                                                       'type', 'max_load', 'value', v_ex.max_load, 'previous', v_prev);
        end if;
      end if;
    end if;

    -- Recorde de 1RM estimado
    if v_ex.e1rm is not null then
      select max(value) into v_prev from public.personal_records
      where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'estimated_1rm';
      if v_prev is null or v_ex.e1rm > v_prev then
        insert into public.personal_records (user_id, exercise_id, record_type, value, session_id, is_baseline, achieved_at)
        values (v_uid, v_ex.exercise_id, 'estimated_1rm', v_ex.e1rm, p_session_id, v_prev is null, v_now)
        on conflict do nothing;
        if v_prev is not null then
          v_records := v_records || jsonb_build_object('exercise_id', v_ex.exercise_id, 'exercise_name', v_ex.exercise_name,
                                                       'type', 'estimated_1rm', 'value', v_ex.e1rm, 'previous', v_prev);
        end if;
      end if;
    end if;

    -- Recorde de volume do exercício na sessão
    if v_ex.volume > 0 then
      select max(value) into v_prev from public.personal_records
      where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'session_volume';
      if v_prev is null or v_ex.volume > v_prev then
        insert into public.personal_records (user_id, exercise_id, record_type, value, session_id, is_baseline, achieved_at)
        values (v_uid, v_ex.exercise_id, 'session_volume', v_ex.volume, p_session_id, v_prev is null, v_now)
        on conflict do nothing;
      end if;
    end if;
  end loop;

  select coalesce(sum(coalesce(reps, 0) * coalesce(load_kg, 0)), 0) as volume,
         count(*)::int as sets, coalesce(sum(reps), 0)::int as reps
  into v_totals
  from public.workout_sets where session_id = p_session_id and user_id = v_uid and completed;

  update public.workout_session_exercises set status = 'skipped'
  where participant_id = v_part.id and status = 'pending';
  update public.workout_session_exercises set status = 'completed', completed_at = coalesce(completed_at, v_now)
  where participant_id = v_part.id and status = 'in_progress';

  update public.workout_session_participants
  set status = 'finished', state = 'finished', finished_at = v_now, rest_ends_at = null,
      rest_paused_remaining_seconds = null, current_exercise_id = null,
      total_volume_kg = v_totals.volume, total_sets = v_totals.sets, total_reps = v_totals.reps,
      duration_seconds = greatest(0, extract(epoch from (v_now - coalesce(v_part.joined_at, v_session.started_at, v_now)))::int)
  where id = v_part.id;

  -- convite não aceito deixa de valer quando o criador termina
  update public.workout_session_participants set status = 'declined'
  where session_id = p_session_id and status = 'invited';

  if not exists (select 1 from public.workout_session_participants where session_id = p_session_id and status = 'active') then
    update public.workout_sessions set status = 'completed', ended_at = v_now where id = p_session_id;
  end if;

  if v_session.kind = 'joint' then
    insert into public.shared_session_events (session_id, user_id, event_type) values (p_session_id, v_uid, 'finished');
  end if;

  perform public.emit_activity(v_uid, 'workout_finished', p_session_id,
    jsonb_build_object('title', v_session.title, 'sets', v_totals.sets));
  if jsonb_array_length(v_records) > 0 then
    perform public.emit_activity(v_uid, 'personal_record', p_session_id,
      jsonb_build_object('exercise_name', v_records -> 0 ->> 'exercise_name', 'count', jsonb_array_length(v_records)));
  end if;

  return jsonb_build_object(
    'participant_id', v_part.id,
    'total_volume_kg', v_totals.volume,
    'total_sets', v_totals.sets,
    'total_reps', v_totals.reps,
    'records', v_records
  );
end;
$$;

-- Abandonar treino sem registrar no histórico
create or replace function public.abandon_session_participation(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.workout_session_participants
  set status = 'left', state = 'finished', rest_ends_at = null, current_exercise_id = null
  where session_id = p_session_id and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'Treino em andamento não encontrado.' using errcode = 'P0002'; end if;
  update public.workout_session_participants set status = 'declined'
  where session_id = p_session_id and status = 'invited';
  insert into public.shared_session_events (session_id, user_id, event_type) values (p_session_id, auth.uid(), 'left');
  if not exists (select 1 from public.workout_session_participants where session_id = p_session_id and status = 'active') then
    update public.workout_sessions
    set status = case when exists (select 1 from public.workout_session_participants
                                   where session_id = p_session_id and status = 'finished')
                      then 'completed' else 'cancelled' end,
        ended_at = now()
    where id = p_session_id;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Triggers de integridade
-- -----------------------------------------------------------------------------
-- Séries: user_id e session_id sempre derivados do servidor; só a própria pessoa,
-- só em exercício próprio e só com participação ativa.
create or replace function public.workout_sets_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_se public.workout_session_exercises;
  v_status text;
begin
  if tg_op = 'UPDATE' then
    new.session_exercise_id := old.session_exercise_id;
    new.set_number := old.set_number;
  end if;
  select * into v_se from public.workout_session_exercises where id = new.session_exercise_id;
  if v_se.id is null or v_se.user_id <> auth.uid() then
    raise exception 'Você só pode registrar as suas próprias séries.' using errcode = '42501';
  end if;
  select status into v_status from public.workout_session_participants where id = v_se.participant_id;
  if v_status <> 'active' then
    raise exception 'Este treino já foi encerrado.' using errcode = 'P0001';
  end if;
  new.user_id := v_se.user_id;
  new.session_id := v_se.session_id;
  if new.completed and new.completed_at is null then new.completed_at := now(); end if;
  if not new.completed then new.completed_at := null; end if;
  return new;
end;
$$;
create trigger workout_sets_guard before insert or update on public.workout_sets
  for each row execute function public.workout_sets_guard();

create or replace function public.workout_sets_delete_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.workout_session_participants p
                 join public.workout_session_exercises se on se.participant_id = p.id
                 where se.id = old.session_exercise_id and p.status = 'active') then
    raise exception 'Este treino já foi encerrado.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger workout_sets_delete_guard before delete on public.workout_sets
  for each row execute function public.workout_sets_delete_guard();

-- Exercício atual precisa ser da própria pessoa
create or replace function public.participants_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_exercise_id is not null and not exists (
    select 1 from public.workout_session_exercises where id = new.current_exercise_id and participant_id = new.id
  ) then
    raise exception 'Exercício inválido para este participante.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger participants_guard before update on public.workout_session_participants
  for each row execute function public.participants_guard();

-- Exercícios de sessão: atividade compartilhada ao iniciar/concluir
create or replace function public.session_exercises_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.status is distinct from old.status and new.status in ('in_progress', 'completed') then
    if exists (select 1 from public.workout_session_participants where id = new.participant_id and status <> 'active') then
      return new;
    end if;
    select name into v_name from public.exercises where id = new.exercise_id;
    perform public.emit_activity(new.user_id,
      case new.status when 'in_progress' then 'exercise_started' else 'exercise_completed' end,
      new.session_id, jsonb_build_object('exercise_name', v_name, 'dedupe', new.id));
  end if;
  if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
  if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  return new;
end;
$$;
create trigger session_exercises_activity before update on public.workout_session_exercises
  for each row execute function public.session_exercises_activity();

create or replace function public.session_exercises_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.workout_session_participants where id = old.participant_id and status = 'active') then
    raise exception 'Este treino já foi encerrado.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger session_exercises_guard before update on public.workout_session_exercises
  for each row execute function public.session_exercises_guard();

-- Eventos compartilhados: user_id sempre do servidor
create or replace function public.shared_events_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.user_id := auth.uid();
  return new;
end;
$$;
create trigger shared_events_stamp before insert on public.shared_session_events
  for each row when (current_setting('role', true) = 'authenticated')
  execute function public.shared_events_stamp();

create or replace function public.shared_timer_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.shared_timer_ends_at, new.shared_timer_duration_seconds, new.shared_timer_paused_remaining_seconds)
     is distinct from (old.shared_timer_ends_at, old.shared_timer_duration_seconds, old.shared_timer_paused_remaining_seconds) then
    new.shared_timer_updated_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger workout_sessions_timer_stamp before update on public.workout_sessions
  for each row execute function public.shared_timer_stamp();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.workout_sessions enable row level security;
alter table public.workout_session_participants enable row level security;
alter table public.workout_session_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.workout_session_private_notes enable row level security;
alter table public.shared_session_events enable row level security;
alter table public.exercise_history enable row level security;
alter table public.personal_records enable row level security;

create policy workout_sessions_select on public.workout_sessions for select to authenticated
  using (public.is_session_participant(id));
-- somente temporizador compartilhado/título é editável pelo cliente, e apenas em sessão ativa
create policy workout_sessions_update on public.workout_sessions for update to authenticated
  using (public.is_session_participant(id) and status in ('waiting', 'active'))
  with check (public.is_session_participant(id));

create policy participants_select on public.workout_session_participants for select to authenticated
  using (public.is_session_participant(session_id));
create policy participants_update on public.workout_session_participants for update to authenticated
  using (user_id = (select auth.uid()) and status = 'active')
  with check (user_id = (select auth.uid()));

create policy session_exercises_select on public.workout_session_exercises for select to authenticated
  using (public.is_session_participant(session_id));
create policy session_exercises_update on public.workout_session_exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy workout_sets_select on public.workout_sets for select to authenticated
  using (public.is_session_participant(session_id));
create policy workout_sets_insert on public.workout_sets for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy workout_sets_update on public.workout_sets for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy workout_sets_delete on public.workout_sets for delete to authenticated
  using (user_id = (select auth.uid()));

create policy private_notes_all on public.workout_session_private_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_session_participant(session_id));

create policy shared_events_select on public.shared_session_events for select to authenticated
  using (public.is_session_participant(session_id));
create policy shared_events_insert on public.shared_session_events for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_session_participant(session_id));

create policy exercise_history_select on public.exercise_history for select to authenticated
  using (user_id = (select auth.uid()) or public.user_shares(user_id, 'progress_stats'));
create policy personal_records_select on public.personal_records for select to authenticated
  using (user_id = (select auth.uid()) or public.user_shares(user_id, 'personal_records'));

-- Privilégios por coluna: o cliente só altera o necessário
revoke insert, update, delete on public.workout_sessions from anon, authenticated;
grant update (title, shared_timer_duration_seconds, shared_timer_ends_at, shared_timer_paused_remaining_seconds)
  on public.workout_sessions to authenticated;

revoke insert, update, delete on public.workout_session_participants from anon, authenticated;
grant update (state, current_exercise_id, rest_duration_seconds, rest_ends_at, rest_paused_remaining_seconds, last_seen_at)
  on public.workout_session_participants to authenticated;

revoke insert, update, delete on public.workout_session_exercises from anon, authenticated;
grant update (status, notes, planned_load_kg, planned_reps_min, planned_reps_max, planned_sets, rest_seconds, position)
  on public.workout_session_exercises to authenticated;

revoke update on public.workout_sets from anon, authenticated;
-- session_exercise_id/set_number são necessários para upsert idempotente; o trigger preserva os valores originais
grant update (session_exercise_id, set_number, reps, load_kg, completed, completed_at) on public.workout_sets to authenticated;

revoke update, delete on public.shared_session_events from anon, authenticated;
revoke insert, update, delete on public.exercise_history, public.personal_records from anon, authenticated;

revoke execute on function public.copy_plan_day_to_participant(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.last_load_for(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.workout_sets_guard() from public, anon, authenticated;
revoke execute on function public.workout_sets_delete_guard() from public, anon, authenticated;
revoke execute on function public.session_exercises_activity() from public, anon, authenticated;
revoke execute on function public.session_exercises_guard() from public, anon, authenticated;
revoke all on all functions in schema public from anon;
