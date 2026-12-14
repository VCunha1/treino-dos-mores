-- =============================================================================
-- 0006 CYCLE SYNC — DADOS PESSOAIS SENSÍVEIS (LGPD art. 11)
-- * Acesso privado por padrão: somente a própria usuária lê/escreve as tabelas.
-- * Parceiro NUNCA lê as tabelas; recebe apenas campos autorizados por categoria
--   através de get_partner_cycle_view(), que verifica o consentimento a cada chamada.
-- * A IA só recebe dados via get_my_cycle_ai_context(), que exige allow_ai_usage.
-- * Previsões são estimativas; não há previsão de ovulação, fertilidade ou contracepção.
-- =============================================================================

create table public.menstrual_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  period_start date not null,
  period_end date,
  perceived_regularity text check (perceived_regularity is null or perceived_regularity in ('regular', 'irregular', 'unsure')),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menstrual_cycles_dates check (period_end is null or period_end >= period_start),
  constraint menstrual_cycles_length check (period_end is null or period_end - period_start <= 20),
  constraint menstrual_cycles_not_future check (period_start <= current_date + 1),
  unique (user_id, period_start)
);
create index menstrual_cycles_user_idx on public.menstrual_cycles (user_id, period_start desc);
create trigger menstrual_cycles_updated_at before update on public.menstrual_cycles
  for each row execute function public.set_updated_at();

-- Sintomas válidos e intensidade 1 (leve) a 3 (intensa)
create or replace function public.valid_cycle_symptoms(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
       where e.key not in ('cramps', 'lower_back_pain', 'bloating', 'headache', 'fatigue', 'breast_tenderness', 'mood_changes', 'other')
          or jsonb_typeof(e.value) <> 'number'
          or (e.value)::text::int not between 1 and 3
     );
$$;

create table public.cycle_symptom_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  log_date date not null,
  symptoms jsonb not null default '{}'::jsonb check (public.valid_cycle_symptoms(symptoms)),
  other_symptoms text check (other_symptoms is null or char_length(other_symptoms) <= 200),
  energy_level smallint check (energy_level is null or energy_level between 1 and 5),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycle_symptom_logs_not_future check (log_date <= current_date + 1),
  unique (user_id, log_date)
);
create index cycle_symptom_logs_user_idx on public.cycle_symptom_logs (user_id, log_date desc);
create trigger cycle_symptom_logs_updated_at before update on public.cycle_symptom_logs
  for each row execute function public.set_updated_at();

-- Todas as permissões começam DESATIVADAS
create table public.cycle_sharing_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  module_enabled boolean not null default false,
  share_estimated_phase boolean not null default false,
  share_next_period_prediction boolean not null default false,
  share_symptoms boolean not null default false,
  share_energy_summary boolean not null default false,
  allow_ai_usage boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger cycle_sharing_preferences_updated_at before update on public.cycle_sharing_preferences
  for each row execute function public.set_updated_at();

-- Trilha de auditoria de consentimento (somente inserção pelo sistema)
create table public.cycle_consent_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null,
  previous_value boolean,
  new_value boolean not null,
  changed_at timestamptz not null default now()
);
create index cycle_consent_audit_user_idx on public.cycle_consent_audit (user_id, changed_at desc);

create or replace function public.cycle_consent_audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := to_jsonb(new);
begin
  foreach k in array array['module_enabled', 'share_estimated_phase', 'share_next_period_prediction',
                           'share_symptoms', 'share_energy_summary', 'allow_ai_usage'] loop
    if tg_op = 'INSERT' or (v_old -> k) is distinct from (v_new -> k) then
      insert into public.cycle_consent_audit (user_id, permission, previous_value, new_value)
      values (new.user_id, k, (v_old ->> k)::boolean, (v_new ->> k)::boolean);
    end if;
  end loop;
  return new;
end;
$$;
create trigger cycle_sharing_preferences_audit after insert or update on public.cycle_sharing_preferences
  for each row execute function public.cycle_consent_audit_trigger();

-- Novo usuário: preferências do Cycle Sync (tudo desativado)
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
  insert into public.notification_preferences (user_id) values (new.id);
  insert into public.cycle_sharing_preferences (user_id) values (new.id);
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Estatísticas e estimativa (interno; nunca exposto diretamente)
-- Estimativa só é "confiável" com >= 2 intervalos completos, todos entre 21 e 45
-- dias, variação <= 7 dias e sem a usuária indicar ciclo irregular.
-- -----------------------------------------------------------------------------
create or replace function public.cycle_stats_internal(p_user uuid, p_today date default current_date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_intervals int[];
  v_n int;
  v_avg numeric;
  v_min int;
  v_max int;
  v_last_start date;
  v_last_end date;
  v_avg_period numeric;
  v_irregular boolean;
  v_reliable boolean;
  v_next date;
  v_ongoing boolean;
  v_phase text;
begin
  select array_agg(diff order by period_start) into v_intervals
  from (
    select period_start, period_start - lag(period_start) over (order by period_start) as diff
    from public.menstrual_cycles where user_id = p_user and period_start <= p_today
  ) t where diff is not null;

  -- usa apenas os 6 intervalos mais recentes
  v_intervals := coalesce(v_intervals[greatest(1, coalesce(array_length(v_intervals, 1), 0) - 5):], '{}');
  v_n := coalesce(array_length(v_intervals, 1), 0);
  select avg(x), min(x), max(x) into v_avg, v_min, v_max from unnest(v_intervals) x;

  select period_start, period_end into v_last_start, v_last_end
  from public.menstrual_cycles where user_id = p_user and period_start <= p_today
  order by period_start desc limit 1;

  select avg(period_end - period_start + 1) into v_avg_period
  from public.menstrual_cycles where user_id = p_user and period_end is not null;

  select perceived_regularity = 'irregular' into v_irregular
  from public.menstrual_cycles where user_id = p_user and perceived_regularity is not null
  order by period_start desc limit 1;

  v_reliable := v_n >= 2 and v_min >= 21 and v_max <= 45 and (v_max - v_min) <= 7 and coalesce(v_irregular, false) = false;
  if v_reliable then
    v_next := v_last_start + round(v_avg)::int;
  end if;

  v_ongoing := v_last_start is not null and (
    (v_last_end is not null and p_today between v_last_start and v_last_end)
    or (v_last_end is null and p_today - v_last_start between 0 and 9)
  );

  v_phase := case
    when v_last_start is null then 'unknown'
    when v_ongoing then 'menstruation_logged'
    when v_reliable and v_next - p_today between 0 and 3 then 'period_expected_soon'
    else 'outside_period'
  end;

  return jsonb_build_object(
    'cycles_logged', (select count(*) from public.menstrual_cycles where user_id = p_user),
    'intervals_count', v_n,
    'average_cycle_length', case when v_n >= 1 then round(v_avg, 1) end,
    'min_cycle_length', v_min,
    'max_cycle_length', v_max,
    'average_period_length', round(v_avg_period, 1),
    'last_period_start', v_last_start,
    'last_period_end', v_last_end,
    'period_ongoing', v_ongoing,
    'prediction_reliable', v_reliable,
    'predicted_next_start', v_next,
    'prediction_window_days', case when v_reliable then greatest(2, (v_max - v_min) / 2 + 1) end,
    'estimated_phase', v_phase,
    'user_reported_irregular', coalesce(v_irregular, false)
  );
end;
$$;

-- Visão da PRÓPRIA usuária
create or replace function public.get_my_cycle_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null else public.cycle_stats_internal(auth.uid()) end;
$$;

-- Visão do PARCEIRO: somente categorias autorizadas, verificadas a cada chamada.
-- Nunca retorna observações, histórico completo ou datas de registros.
create or replace function public.get_partner_cycle_view()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_partner uuid := public.my_partner_id();
  v_pref public.cycle_sharing_preferences;
  v_stats jsonb;
  v_result jsonb := '{}'::jsonb;
  v_shared text[] := '{}';
  v_energy smallint;
begin
  if v_partner is null then return null; end if;
  select * into v_pref from public.cycle_sharing_preferences where user_id = v_partner;
  if v_pref.user_id is null or not v_pref.module_enabled then
    return jsonb_build_object('shared', '[]'::jsonb);
  end if;

  if v_pref.share_estimated_phase or v_pref.share_next_period_prediction then
    v_stats := public.cycle_stats_internal(v_partner);
  end if;

  if v_pref.share_estimated_phase then
    v_shared := array_append(v_shared, 'estimated_phase');
    v_result := v_result || jsonb_build_object('estimated_phase', v_stats ->> 'estimated_phase');
  end if;

  if v_pref.share_next_period_prediction then
    v_shared := array_append(v_shared, 'next_period_prediction');
    v_result := v_result || jsonb_build_object(
      'prediction_reliable', (v_stats ->> 'prediction_reliable')::boolean,
      'predicted_next_start', case when (v_stats ->> 'prediction_reliable')::boolean then v_stats -> 'predicted_next_start' end,
      'prediction_window_days', case when (v_stats ->> 'prediction_reliable')::boolean then v_stats -> 'prediction_window_days' end
    );
  end if;

  if v_pref.share_symptoms then
    v_shared := array_append(v_shared, 'symptoms');
    v_result := v_result || jsonb_build_object('recent_symptoms', coalesce((
      select jsonb_object_agg(k, maxv) from (
        select e.key as k, max((e.value)::text::int) as maxv
        from public.cycle_symptom_logs l, jsonb_each(l.symptoms) e
        where l.user_id = v_partner and l.log_date between current_date - 2 and current_date
        group by e.key
      ) s), '{}'::jsonb));
  end if;

  if v_pref.share_energy_summary then
    v_shared := array_append(v_shared, 'energy_summary');
    select energy_level into v_energy from public.cycle_symptom_logs
    where user_id = v_partner and energy_level is not null and log_date between current_date - 2 and current_date
    order by log_date desc limit 1;
    v_result := v_result || jsonb_build_object('energy_summary',
      case when v_energy is null then null when v_energy <= 2 then 'low' when v_energy = 3 then 'moderate' else 'good' end);
  end if;

  return v_result || jsonb_build_object('shared', to_jsonb(v_shared));
end;
$$;

-- Contexto para o AI Coach: SOMENTE se a própria usuária autorizou.
-- Mínimo necessário: sintomas e disposição recentes, se há menstruação registrada
-- em andamento e a estimativa (rotulada como tal). Sem observações livres.
create or replace function public.get_my_cycle_ai_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_pref public.cycle_sharing_preferences;
  v_stats jsonb;
begin
  if v_uid is null then return null; end if;
  select * into v_pref from public.cycle_sharing_preferences where user_id = v_uid;
  if v_pref.user_id is null or not v_pref.module_enabled or not v_pref.allow_ai_usage then
    return null;
  end if;
  v_stats := public.cycle_stats_internal(v_uid);
  return jsonb_build_object(
    'period_ongoing_logged', v_stats -> 'period_ongoing',
    'prediction_reliable', v_stats -> 'prediction_reliable',
    'predicted_next_start_estimate', v_stats -> 'predicted_next_start',
    'recent_logs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', log_date, 'symptoms', symptoms, 'other_symptoms', left(other_symptoms, 100), 'energy_level', energy_level)
        order by log_date desc)
      from public.cycle_symptom_logs
      where user_id = v_uid and log_date between current_date - 6 and current_date
    ), '[]'::jsonb)
  );
end;
$$;

-- Exclusão de todos os registros do ciclo pela própria usuária
create or replace function public.delete_my_cycle_data()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.cycle_symptom_logs where user_id = auth.uid();
  delete from public.menstrual_cycles where user_id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- RLS — somente a própria usuária. Não há política para o parceiro.
-- -----------------------------------------------------------------------------
alter table public.menstrual_cycles enable row level security;
alter table public.cycle_symptom_logs enable row level security;
alter table public.cycle_sharing_preferences enable row level security;
alter table public.cycle_consent_audit enable row level security;

create policy menstrual_cycles_own on public.menstrual_cycles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cycle_symptom_logs_own on public.cycle_symptom_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cycle_sharing_preferences_select on public.cycle_sharing_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy cycle_sharing_preferences_update on public.cycle_sharing_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cycle_consent_audit_select on public.cycle_consent_audit for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.menstrual_cycles, public.cycle_symptom_logs, public.cycle_sharing_preferences, public.cycle_consent_audit from anon;
revoke insert, delete on public.cycle_sharing_preferences from authenticated;
revoke update on public.cycle_sharing_preferences from authenticated;
grant update (module_enabled, share_estimated_phase, share_next_period_prediction, share_symptoms,
              share_energy_summary, allow_ai_usage) on public.cycle_sharing_preferences to authenticated;
revoke insert, update, delete on public.cycle_consent_audit from authenticated;

revoke execute on function public.cycle_stats_internal(uuid, date) from public, anon, authenticated;
revoke execute on function public.cycle_consent_audit_trigger() from public, anon, authenticated;
revoke all on all functions in schema public from anon;
