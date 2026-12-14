-- =============================================================================
-- 0003 ATIVIDADE COMPARTILHADA E NOTIFICAÇÕES INTERNAS
-- Notificações nunca contêm dados de saúde, Cycle Sync ou observações pessoais.
-- =============================================================================

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  partner_workout_started boolean not null default true,
  partner_exercise_progress boolean not null default false, -- desligado por padrão (evita excesso)
  partner_workout_finished boolean not null default true,
  partner_personal_record boolean not null default true,
  joint_session_invites boolean not null default true,
  plan_changes boolean not null default true,
  couple_updates boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function public.set_updated_at();

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete set null,
  event_type text not null check (event_type in (
    'workout_started', 'exercise_started', 'exercise_completed', 'workout_finished',
    'personal_record', 'joint_session_created', 'joint_session_joined')),
  session_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_events_actor_idx on public.activity_events (actor_id, created_at desc);
create index activity_events_couple_idx on public.activity_events (couple_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null check (char_length(type) <= 60),
  title text not null check (char_length(title) <= 160),
  body text check (body is null or char_length(body) <= 500),
  link text check (link is null or link ~ '^/'),
  data jsonb not null default '{}'::jsonb,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create unique index notifications_dedupe_uidx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

-- Novo usuário também recebe preferências de notificação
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
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Entrega de notificação respeitando preferência do destinatário (interno)
-- -----------------------------------------------------------------------------
create or replace function public.deliver_notification(
  p_recipient uuid, p_actor uuid, p_category text, p_type text,
  p_title text, p_body text, p_link text, p_data jsonb, p_dedupe_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if p_recipient is null then return; end if;
  execute format('select %I from public.notification_preferences where user_id = $1', p_category)
    into v_enabled using p_recipient;
  if coalesce(v_enabled, true) is not true then return; end if;

  insert into public.notifications (user_id, actor_id, type, title, body, link, data, dedupe_key)
  values (p_recipient, p_actor, p_type, left(p_title, 160), left(p_body, 500), p_link, coalesce(p_data, '{}'::jsonb), p_dedupe_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

-- Registra atividade e notifica o parceiro se o autor compartilha atividade de treino
create or replace function public.emit_activity(
  p_actor uuid, p_type text, p_session uuid, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_couple uuid;
  v_partner uuid;
  v_shares boolean;
  v_name text;
  v_category text;
  v_title text;
  v_body text;
  v_link text;
begin
  select cm.couple_id into v_couple from public.couple_members cm where cm.user_id = p_actor;
  insert into public.activity_events (actor_id, couple_id, event_type, session_id, payload)
  values (p_actor, v_couple, p_type, p_session, coalesce(p_payload, '{}'::jsonb));

  if v_couple is null then return; end if;
  select user_id into v_partner from public.couple_members where couple_id = v_couple and user_id <> p_actor;
  if v_partner is null then return; end if;

  select share_workout_activity into v_shares from public.user_sharing_preferences where user_id = p_actor;
  if coalesce(v_shares, false) is not true then return; end if;

  select coalesce(nullif(display_name, ''), 'Seu par') into v_name from public.profiles where id = p_actor;

  case p_type
    when 'workout_started' then
      v_category := 'partner_workout_started';
      v_title := v_name || ' começou um treino';
      v_body := nullif(p_payload ->> 'title', '');
    when 'exercise_started' then
      v_category := 'partner_exercise_progress';
      v_title := v_name || ' começou ' || coalesce(p_payload ->> 'exercise_name', 'um exercício');
    when 'exercise_completed' then
      v_category := 'partner_exercise_progress';
      v_title := v_name || ' concluiu ' || coalesce(p_payload ->> 'exercise_name', 'um exercício');
    when 'workout_finished' then
      v_category := 'partner_workout_finished';
      v_title := v_name || ' finalizou o treino';
      v_body := nullif(p_payload ->> 'title', '');
    when 'personal_record' then
      v_category := 'partner_personal_record';
      v_title := v_name || ' bateu um recorde pessoal!';
      v_body := coalesce(p_payload ->> 'exercise_name', '');
    else
      return; -- convites e entradas em sessão conjunta são notificados diretamente
  end case;

  v_link := '/inicio';
  perform public.deliver_notification(
    v_partner, p_actor, v_category, p_type, v_title, v_body, v_link,
    jsonb_build_object('session_id', p_session),
    -- dedupe: evita repetir o mesmo evento da mesma sessão/exercício
    p_type || ':' || coalesce(p_session::text, '') || ':' || coalesce(p_payload ->> 'dedupe', '')
  );
end;
$$;

-- Notifica o admin quando a parceira aceita o convite
create or replace function public.on_couple_member_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid;
  v_name text;
begin
  if new.role <> 'partner' then return new; end if;
  select user_id into v_admin from public.couple_members where couple_id = new.couple_id and role = 'admin';
  select coalesce(nullif(display_name, ''), 'Seu par') into v_name from public.profiles where id = new.user_id;
  perform public.deliver_notification(
    v_admin, new.user_id, 'couple_updates', 'couple_joined',
    v_name || ' aceitou seu convite', 'Agora vocês podem treinar juntos.', '/casal', '{}'::jsonb,
    'couple_joined:' || new.couple_id
  );
  return new;
end;
$$;
create trigger couple_members_joined after insert on public.couple_members
  for each row execute function public.on_couple_member_joined();

-- Notifica a pessoa quando o administrador altera um planejamento dela
create or replace function public.on_plan_changed_by_other()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_plan uuid;
  v_title text;
  v_name text;
  v_row record;
begin
  v_row := case when tg_op = 'DELETE' then old else new end;
  if tg_table_name = 'workout_plans' then
    v_plan := v_row.id;
  elsif tg_table_name = 'workout_plan_days' then
    v_plan := v_row.plan_id;
  else
    select d.plan_id into v_plan from public.workout_plan_days d where d.id = v_row.plan_day_id;
  end if;
  select owner_id, title into v_owner, v_title from public.workout_plans where id = v_plan;
  if v_owner is null and tg_table_name = 'workout_plans' then
    v_owner := v_row.owner_id; v_title := v_row.title;
  end if;
  if v_owner is null or auth.uid() is null or v_owner = auth.uid() then
    return null;
  end if;
  select coalesce(nullif(display_name, ''), 'Seu par') into v_name from public.profiles where id = auth.uid();
  perform public.deliver_notification(
    v_owner, auth.uid(), 'plan_changes', 'plan_changed',
    v_name || ' atualizou seu planejamento', v_title,
    case when tg_op = 'DELETE' and tg_table_name = 'workout_plans' then '/planejamento' else '/planejamento/' || v_plan end,
    jsonb_build_object('plan_id', v_plan),
    -- no máximo uma notificação por plano a cada 30 minutos
    'plan_changed:' || v_plan || ':' || floor(extract(epoch from now()) / 1800)::bigint
  );
  return null;
end;
$$;
create trigger workout_plans_notify after insert or update or delete on public.workout_plans
  for each row execute function public.on_plan_changed_by_other();
create trigger workout_plan_days_notify after insert or update or delete on public.workout_plan_days
  for each row execute function public.on_plan_changed_by_other();
create trigger workout_plan_exercises_notify after insert or update or delete on public.workout_plan_exercises
  for each row execute function public.on_plan_changed_by_other();

-- Marcar todas como lidas
create or replace function public.mark_all_notifications_read()
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.notification_preferences enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;

create policy notification_preferences_select on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy notification_preferences_update on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy activity_events_select on public.activity_events for select to authenticated
  using (actor_id = (select auth.uid())
         or (couple_id = public.my_couple_id() and public.user_shares(actor_id, 'workout_activity')));

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

revoke insert, delete on public.notification_preferences from anon, authenticated;
revoke insert, update, delete on public.activity_events from anon, authenticated;
revoke insert, update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke execute on function public.deliver_notification(uuid, uuid, text, text, text, text, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.emit_activity(uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.on_couple_member_joined() from public, anon, authenticated;
revoke execute on function public.on_plan_changed_by_other() from public, anon, authenticated;
revoke all on all functions in schema public from anon;
