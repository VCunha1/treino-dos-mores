-- =============================================================================
-- 0005 METAS E AI COACH
-- =============================================================================

create table public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  scope text not null default 'individual' check (scope in ('individual', 'couple')),
  couple_id uuid references public.couples (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  metric text not null check (metric in (
    'exercise_max_load', 'weekly_sessions', 'monthly_sessions', 'monthly_volume',
    'joint_sessions_month', 'custom')),
  exercise_id uuid references public.exercises (id) on delete set null,
  target_value numeric(12, 2) not null check (target_value > 0),
  manual_progress numeric(12, 2) check (manual_progress is null or manual_progress >= 0),
  unit text check (unit is null or char_length(unit) <= 20),
  start_date date not null default current_date,
  deadline date,
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_goals_couple check ((scope = 'couple') = (couple_id is not null)),
  constraint user_goals_exercise check (metric <> 'exercise_max_load' or exercise_id is not null),
  constraint user_goals_deadline check (deadline is null or deadline >= start_date)
);
create index user_goals_user_idx on public.user_goals (user_id, status);
create index user_goals_couple_idx on public.user_goals (couple_id) where couple_id is not null;
create trigger user_goals_updated_at before update on public.user_goals
  for each row execute function public.set_updated_at();

create or replace function public.user_goals_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    if new.scope = 'couple' then
      new.couple_id := public.my_couple_id();
      if new.couple_id is null then
        raise exception 'Metas do casal exigem um vínculo ativo.' using errcode = 'P0001';
      end if;
    else
      new.couple_id := null;
    end if;
  else
    new.user_id := old.user_id;
    new.scope := old.scope;
    new.couple_id := old.couple_id;
  end if;
  if new.status = 'achieved' and new.achieved_at is null then new.achieved_at := now(); end if;
  return new;
end;
$$;
create trigger user_goals_stamp before insert or update on public.user_goals
  for each row execute function public.user_goals_stamp();

alter table public.user_goals enable row level security;
create policy user_goals_select on public.user_goals for select to authenticated
  using (user_id = (select auth.uid())
         or (scope = 'couple' and couple_id = public.my_couple_id())
         or (scope = 'individual' and public.user_shares(user_id, 'progress_stats')));
create policy user_goals_insert on public.user_goals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy user_goals_update on public.user_goals for update to authenticated
  using (user_id = (select auth.uid()) or (scope = 'couple' and couple_id = public.my_couple_id()))
  with check (user_id = (select auth.uid()) or (scope = 'couple' and couple_id = public.my_couple_id()));
create policy user_goals_delete on public.user_goals for delete to authenticated
  using (user_id = (select auth.uid()) or (scope = 'couple' and couple_id = public.my_couple_id()));

-- -----------------------------------------------------------------------------
-- AI COACH
-- -----------------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  title text not null default 'Nova conversa' check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  -- categorias de dados usadas para gerar a resposta (transparência)
  context_used text[] not null default '{}',
  provider text,
  model text,
  created_at timestamptz not null default now()
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  message_id uuid references public.ai_messages (id) on delete set null,
  plan_id uuid not null references public.workout_plans (id) on delete cascade,
  title text not null check (char_length(title) <= 160),
  rationale text check (rationale is null or char_length(rationale) <= 4000),
  changes jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'applied', 'rejected')),
  applied_changes jsonb,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index ai_suggestions_user_idx on public.ai_suggestions (user_id, status, created_at desc);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_suggestions enable row level security;

create policy ai_conversations_own on public.ai_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_messages_select on public.ai_messages for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_messages_insert on public.ai_messages for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.ai_conversations c
                          where c.id = conversation_id and c.user_id = (select auth.uid())));
create policy ai_suggestions_select on public.ai_suggestions for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_suggestions_insert on public.ai_suggestions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.plan_owner(plan_id) = (select auth.uid()));

revoke update, delete on public.ai_messages from anon, authenticated;
revoke update, delete on public.ai_suggestions from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Aplicar ou recusar sugestão: SOMENTE por ação explícita do usuário.
-- SECURITY INVOKER: todas as escritas passam pela RLS do próprio usuário.
-- Operações aceitas (changes.operations[]):
--   {op:'update_exercise', plan_exercise_id, fields:{sets,reps_min,reps_max,initial_load_kg,rest_seconds,technique,notes}}
--   {op:'replace_exercise', plan_exercise_id, exercise_id}
--   {op:'add_exercise', plan_day_id, exercise_id, sets, reps_min, reps_max, initial_load_kg, rest_seconds}
--   {op:'remove_exercise', plan_exercise_id}
--   {op:'reorder_exercises', plan_day_id, ordered_ids:[...]}
-- -----------------------------------------------------------------------------
create or replace function public.decide_ai_suggestion(p_suggestion_id uuid, p_accept boolean, p_edited_changes jsonb default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_s public.ai_suggestions;
  v_changes jsonb;
  v_op jsonb;
  v_fields jsonb;
  v_pe uuid;
  v_day uuid;
  v_count int := 0;
begin
  -- habilita (apenas nesta transação) a política de UPDATE usada pelo FOR UPDATE e pela decisão
  perform set_config('app.ai_decision', 'on', true);
  select * into v_s from public.ai_suggestions where id = p_suggestion_id and user_id = auth.uid() for update;
  if v_s.id is null then raise exception 'Sugestão não encontrada.' using errcode = 'P0002'; end if;
  if v_s.status <> 'pending' then raise exception 'Esta sugestão já foi decidida.' using errcode = 'P0001'; end if;
  if public.plan_owner(v_s.plan_id) is distinct from auth.uid() then
    raise exception 'Sem permissão para alterar este planejamento.' using errcode = '42501';
  end if;

  if not p_accept then
    update public.ai_suggestions set status = 'rejected', decided_at = now() where id = v_s.id;
    return jsonb_build_object('status', 'rejected');
  end if;

  v_changes := coalesce(p_edited_changes, v_s.changes);
  if jsonb_typeof(v_changes -> 'operations') <> 'array' then
    raise exception 'Formato de alterações inválido.' using errcode = '22023';
  end if;

  for v_op in select * from jsonb_array_elements(v_changes -> 'operations') loop
    case v_op ->> 'op'
      when 'update_exercise' then
        v_pe := (v_op ->> 'plan_exercise_id')::uuid;
        v_fields := coalesce(v_op -> 'fields', '{}'::jsonb);
        if not exists (select 1 from public.workout_plan_exercises pe join public.workout_plan_days d on d.id = pe.plan_day_id
                       where pe.id = v_pe and d.plan_id = v_s.plan_id) then
          raise exception 'Exercício fora do planejamento sugerido.' using errcode = '22023';
        end if;
        update public.workout_plan_exercises set
          sets = coalesce((v_fields ->> 'sets')::smallint, sets),
          reps_min = coalesce((v_fields ->> 'reps_min')::smallint, reps_min),
          reps_max = coalesce((v_fields ->> 'reps_max')::smallint, reps_max),
          initial_load_kg = case when v_fields ? 'initial_load_kg' then (v_fields ->> 'initial_load_kg')::numeric else initial_load_kg end,
          rest_seconds = coalesce((v_fields ->> 'rest_seconds')::smallint, rest_seconds),
          technique = coalesce(v_fields ->> 'technique', technique),
          notes = case when v_fields ? 'notes' then left(v_fields ->> 'notes', 1000) else notes end
        where id = v_pe;
      when 'replace_exercise' then
        v_pe := (v_op ->> 'plan_exercise_id')::uuid;
        if not exists (select 1 from public.workout_plan_exercises pe join public.workout_plan_days d on d.id = pe.plan_day_id
                       where pe.id = v_pe and d.plan_id = v_s.plan_id) then
          raise exception 'Exercício fora do planejamento sugerido.' using errcode = '22023';
        end if;
        update public.workout_plan_exercises set exercise_id = (v_op ->> 'exercise_id')::uuid where id = v_pe;
      when 'add_exercise' then
        v_day := (v_op ->> 'plan_day_id')::uuid;
        if not exists (select 1 from public.workout_plan_days where id = v_day and plan_id = v_s.plan_id) then
          raise exception 'Dia fora do planejamento sugerido.' using errcode = '22023';
        end if;
        insert into public.workout_plan_exercises (plan_day_id, exercise_id, position, sets, reps_min, reps_max, initial_load_kg, rest_seconds)
        values (v_day, (v_op ->> 'exercise_id')::uuid,
                coalesce((select max(position) + 1 from public.workout_plan_exercises where plan_day_id = v_day), 0),
                coalesce((v_op ->> 'sets')::smallint, 3), coalesce((v_op ->> 'reps_min')::smallint, 8),
                coalesce((v_op ->> 'reps_max')::smallint, 12), (v_op ->> 'initial_load_kg')::numeric,
                coalesce((v_op ->> 'rest_seconds')::smallint, 90));
      when 'remove_exercise' then
        v_pe := (v_op ->> 'plan_exercise_id')::uuid;
        delete from public.workout_plan_exercises pe using public.workout_plan_days d
        where pe.id = v_pe and d.id = pe.plan_day_id and d.plan_id = v_s.plan_id;
      when 'reorder_exercises' then
        v_day := (v_op ->> 'plan_day_id')::uuid;
        if not exists (select 1 from public.workout_plan_days where id = v_day and plan_id = v_s.plan_id) then
          raise exception 'Dia fora do planejamento sugerido.' using errcode = '22023';
        end if;
        perform public.reorder_plan_exercises(v_day, array(select jsonb_array_elements_text(v_op -> 'ordered_ids')::uuid));
      else
        raise exception 'Operação desconhecida: %', v_op ->> 'op' using errcode = '22023';
    end case;
    v_count := v_count + 1;
  end loop;

  update public.ai_suggestions
  set status = 'applied', decided_at = now(), applied_changes = v_changes
  where id = v_s.id;
  return jsonb_build_object('status', 'applied', 'operations', v_count);
end;
$$;

-- decide_ai_suggestion atualiza a sugestão sob a RLS do usuário: libera somente
-- via função (flag transacional), nunca por UPDATE direto do cliente.
grant update (status, decided_at, applied_changes) on public.ai_suggestions to authenticated;
create policy ai_suggestions_update on public.ai_suggestions for update to authenticated
  using (user_id = (select auth.uid()) and current_setting('app.ai_decision', true) = 'on')
  with check (user_id = (select auth.uid()));

revoke execute on function public.user_goals_stamp() from public, anon, authenticated;
revoke all on all functions in schema public from anon;
