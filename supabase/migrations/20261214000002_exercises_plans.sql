-- =============================================================================
-- 0002 BIBLIOTECA DE EXERCÍCIOS E PLANEJAMENTOS
-- =============================================================================

create type public.muscle_group as enum (
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs', 'other'
);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade, -- null = biblioteca do sistema
  name text not null check (char_length(name) between 2 and 120),
  primary_muscle public.muscle_group not null,
  secondary_muscles public.muscle_group[] not null default '{}',
  equipment text check (equipment is null or char_length(equipment) <= 80),
  description text check (description is null or char_length(description) <= 2000),
  instructions text check (instructions is null or char_length(instructions) <= 4000),
  media_url text check (media_url is null or media_url ~ '^https://'),
  safety_notes text check (safety_notes is null or char_length(safety_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index exercises_system_name_uidx on public.exercises (lower(name)) where owner_id is null;
create unique index exercises_owner_name_uidx on public.exercises (owner_id, lower(name)) where owner_id is not null;
create index exercises_muscle_idx on public.exercises (primary_muscle);
create trigger exercises_updated_at before update on public.exercises
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- PLANEJAMENTOS
-- -----------------------------------------------------------------------------
create table public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 100),
  description text check (description is null or char_length(description) <= 2000),
  split_type text not null default 'CUSTOM'
    check (split_type in ('ABC', 'ABCD', 'ABCDE', 'UPPER_LOWER', 'PPL', 'FULL_BODY', 'CUSTOM')),
  goal text check (goal is null or char_length(goal) <= 300),
  status text not null default 'active' check (status in ('active', 'archived')),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_plans_dates check (end_date is null or start_date is null or end_date >= start_date)
);
create index workout_plans_owner_idx on public.workout_plans (owner_id, status);
create trigger workout_plans_updated_at before update on public.workout_plans
  for each row execute function public.set_updated_at();

create table public.workout_plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.workout_plans (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  focus text check (focus is null or char_length(focus) <= 120),
  position smallint not null default 0,
  weekdays smallint[] not null default '{}'
    check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_plan_days_plan_idx on public.workout_plan_days (plan_id, position);
create trigger workout_plan_days_updated_at before update on public.workout_plan_days
  for each row execute function public.set_updated_at();

create table public.workout_plan_exercises (
  id uuid primary key default gen_random_uuid(),
  plan_day_id uuid not null references public.workout_plan_days (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null default 0,
  sets smallint not null default 3 check (sets between 1 and 20),
  reps_min smallint not null default 8 check (reps_min between 1 and 200),
  reps_max smallint not null default 12 check (reps_max between 1 and 200),
  initial_load_kg numeric(6, 2) check (initial_load_kg is null or initial_load_kg between 0 and 1000),
  rest_seconds smallint not null default 90 check (rest_seconds between 0 and 900),
  technique text not null default 'none'
    check (technique in ('none', 'drop_set', 'rest_pause', 'bi_set', 'tri_set', 'super_set',
                         'pyramid', 'reverse_pyramid', 'cluster', 'isometry', 'negative', 'custom')),
  technique_notes text check (technique_notes is null or char_length(technique_notes) <= 500),
  objective text check (objective is null or char_length(objective) <= 300),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_plan_exercises_reps check (reps_max >= reps_min)
);
create index workout_plan_exercises_day_idx on public.workout_plan_exercises (plan_day_id, position);
create index workout_plan_exercises_exercise_idx on public.workout_plan_exercises (exercise_id);
create trigger workout_plan_exercises_updated_at before update on public.workout_plan_exercises
  for each row execute function public.set_updated_at();

-- Auditoria/segurança: created_by/updated_by nunca vêm do cliente
create or replace function public.workout_plans_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.owner_id := old.owner_id;     -- dono não pode ser trocado
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger workout_plans_stamp before insert or update on public.workout_plans
  for each row execute function public.workout_plans_stamp();

-- Impede mover dias/exercícios entre planos de donos diferentes
create or replace function public.plan_children_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'workout_plan_days' then
    if new.plan_id <> old.plan_id then
      raise exception 'Não é permitido mover um dia para outro planejamento.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.plan_day_id <> old.plan_day_id then
    if (select p.owner_id from public.workout_plan_days d join public.workout_plans p on p.id = d.plan_id where d.id = new.plan_day_id)
       is distinct from
       (select p.owner_id from public.workout_plan_days d join public.workout_plans p on p.id = d.plan_id where d.id = old.plan_day_id) then
      raise exception 'Não é permitido mover exercícios entre planejamentos de pessoas diferentes.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger workout_plan_days_guard before update on public.workout_plan_days
  for each row execute function public.plan_children_guard();
create trigger workout_plan_exercises_guard before update on public.workout_plan_exercises
  for each row execute function public.plan_children_guard();

-- Helpers de acesso a planos
create or replace function public.plan_owner(p_plan_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select owner_id from public.workout_plans where id = p_plan_id; $$;

create or replace function public.plan_day_owner(p_day_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.owner_id from public.workout_plan_days d
  join public.workout_plans p on p.id = d.plan_id where d.id = p_day_id;
$$;

create or replace function public.can_view_plans_of(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.can_manage_plans_of(target) or public.user_shares(target, 'plans'); $$;

-- Exercício personalizado acessível? (sistema, próprio ou do parceiro)
create or replace function public.can_use_exercise(p_exercise_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.exercises e
    where e.id = p_exercise_id
      and (e.owner_id is null or e.owner_id = auth.uid() or public.is_partner(e.owner_id))
  );
$$;

-- -----------------------------------------------------------------------------
-- Duplicar planejamento (transacional)
-- -----------------------------------------------------------------------------
create or replace function public.duplicate_workout_plan(p_plan_id uuid, p_new_title text default null)
returns uuid
language plpgsql
security invoker -- RLS do chamador se aplica a cada leitura e escrita
set search_path = ''
as $$
declare
  v_plan public.workout_plans;
  v_new_plan uuid;
  v_day record;
  v_new_day uuid;
begin
  select * into v_plan from public.workout_plans where id = p_plan_id;
  if v_plan.id is null then raise exception 'Planejamento não encontrado.' using errcode = 'P0002'; end if;
  if not public.can_manage_plans_of(v_plan.owner_id) then
    raise exception 'Sem permissão para duplicar este planejamento.' using errcode = '42501';
  end if;

  insert into public.workout_plans (owner_id, title, description, split_type, goal, status, start_date, end_date)
  values (v_plan.owner_id, left(coalesce(nullif(trim(p_new_title), ''), v_plan.title || ' (cópia)'), 100),
          v_plan.description, v_plan.split_type, v_plan.goal, 'active', null, null)
  returning id into v_new_plan;

  for v_day in select * from public.workout_plan_days where plan_id = p_plan_id order by position loop
    insert into public.workout_plan_days (plan_id, name, focus, position, weekdays, notes)
    values (v_new_plan, v_day.name, v_day.focus, v_day.position, v_day.weekdays, v_day.notes)
    returning id into v_new_day;

    insert into public.workout_plan_exercises
      (plan_day_id, exercise_id, position, sets, reps_min, reps_max, initial_load_kg, rest_seconds,
       technique, technique_notes, objective, notes)
    select v_new_day, exercise_id, position, sets, reps_min, reps_max, initial_load_kg, rest_seconds,
           technique, technique_notes, objective, notes
    from public.workout_plan_exercises where plan_day_id = v_day.id;
  end loop;
  return v_new_plan;
end;
$$;

-- Reordenar exercícios de um dia de uma vez
create or replace function public.reorder_plan_exercises(p_day_id uuid, p_ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.can_manage_plans_of(public.plan_day_owner(p_day_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.workout_plan_exercises e
  set position = o.ord - 1
  from unnest(p_ordered_ids) with ordinality as o(id, ord)
  where e.id = o.id and e.plan_day_id = p_day_id;
end;
$$;

create or replace function public.reorder_plan_days(p_plan_id uuid, p_ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.can_manage_plans_of(public.plan_owner(p_plan_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.workout_plan_days d
  set position = o.ord - 1
  from unnest(p_ordered_ids) with ordinality as o(id, ord)
  where d.id = o.id and d.plan_id = p_plan_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.exercises enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_plan_days enable row level security;
alter table public.workout_plan_exercises enable row level security;

create policy exercises_select on public.exercises for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()) or public.is_partner(owner_id));
create policy exercises_insert on public.exercises for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy exercises_update on public.exercises for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy exercises_delete on public.exercises for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy workout_plans_select on public.workout_plans for select to authenticated
  using (public.can_view_plans_of(owner_id));
create policy workout_plans_insert on public.workout_plans for insert to authenticated
  with check (public.can_manage_plans_of(owner_id));
create policy workout_plans_update on public.workout_plans for update to authenticated
  using (public.can_manage_plans_of(owner_id)) with check (public.can_manage_plans_of(owner_id));
create policy workout_plans_delete on public.workout_plans for delete to authenticated
  using (public.can_manage_plans_of(owner_id));

create policy workout_plan_days_select on public.workout_plan_days for select to authenticated
  using (public.can_view_plans_of(public.plan_owner(plan_id)));
create policy workout_plan_days_write on public.workout_plan_days for all to authenticated
  using (public.can_manage_plans_of(public.plan_owner(plan_id)))
  with check (public.can_manage_plans_of(public.plan_owner(plan_id)));

create policy workout_plan_exercises_select on public.workout_plan_exercises for select to authenticated
  using (public.can_view_plans_of(public.plan_day_owner(plan_day_id)));
create policy workout_plan_exercises_write on public.workout_plan_exercises for all to authenticated
  using (public.can_manage_plans_of(public.plan_day_owner(plan_day_id)))
  with check (public.can_manage_plans_of(public.plan_day_owner(plan_day_id))
              and public.can_use_exercise(exercise_id));

revoke execute on function public.workout_plans_stamp() from public, anon, authenticated;
revoke execute on function public.plan_children_guard() from public, anon, authenticated;
revoke all on all functions in schema public from anon;

-- -----------------------------------------------------------------------------
-- BIBLIOTECA DO SISTEMA (dados de referência, não dados de usuário)
-- -----------------------------------------------------------------------------
insert into public.exercises (name, primary_muscle, secondary_muscles, equipment, description, instructions, safety_notes) values
-- Peitoral
('Supino reto com barra', 'chest', '{triceps,shoulders}', 'Barra e banco', 'Exercício básico de empurrar para o peitoral.', 'Deite no banco com os pés firmes no chão. Escápulas retraídas. Desça a barra controladamente até a linha do peito e empurre até estender os cotovelos sem travar.', 'Use um parceiro de segurança ou travas em cargas altas. Evite quicar a barra no peito.'),
('Supino reto com halteres', 'chest', '{triceps,shoulders}', 'Halteres e banco', 'Variação com maior amplitude e trabalho de estabilização.', 'Com os halteres na linha do peito, empurre para cima aproximando-os levemente no topo. Desça com controle.', 'Apoie os halteres nas coxas ao sentar e deitar para proteger os ombros.'),
('Supino inclinado com barra', 'chest', '{shoulders,triceps}', 'Barra e banco inclinado', 'Ênfase na porção clavicular do peitoral.', 'Banco entre 30° e 45°. Desça a barra até a parte alta do peito e empurre.', 'Evite inclinações muito altas, que transferem a carga para os ombros.'),
('Supino inclinado com halteres', 'chest', '{shoulders,triceps}', 'Halteres e banco inclinado', 'Ênfase no peitoral superior com halteres.', 'Banco entre 30° e 45°. Empurre os halteres para cima e desça com controle.', 'Mantenha os punhos alinhados aos antebraços.'),
('Supino declinado', 'chest', '{triceps}', 'Barra e banco declinado', 'Ênfase na porção inferior do peitoral.', 'Prenda as pernas no apoio, desça a barra até a parte baixa do peito e empurre.', 'Peça ajuda para retirar e recolocar a barra.'),
('Crucifixo com halteres', 'chest', '{shoulders}', 'Halteres e banco', 'Movimento de adução horizontal para o peitoral.', 'Cotovelos levemente flexionados, abra os braços em arco até sentir alongamento e retorne.', 'Não desça além do confortável para os ombros.'),
('Crossover na polia', 'chest', '{shoulders}', 'Polia / cross over', 'Adução com tensão constante.', 'Com um pé à frente, traga as manoplas à frente do corpo em arco, contraindo o peitoral.', 'Mantenha o tronco estável e evite usar impulso.'),
('Peck deck', 'chest', '{}', 'Máquina', 'Crucifixo em máquina.', 'Ajuste o banco para que as manoplas fiquem na altura do peito. Feche os braços contraindo o peitoral.', 'Evite abrir excessivamente os braços na volta.'),
('Flexão de braços', 'chest', '{triceps,shoulders,abs}', 'Peso corporal', 'Empurrar no solo com o peso do corpo.', 'Mãos um pouco além da largura dos ombros, corpo alinhado. Desça até o peito se aproximar do chão e empurre.', 'Faça com os joelhos apoiados se não conseguir manter o alinhamento.'),
('Supino máquina', 'chest', '{triceps,shoulders}', 'Máquina', 'Empurrar guiado para o peitoral.', 'Ajuste o banco, empurre as manoplas até estender os cotovelos e retorne controlando.', null),
-- Costas
('Puxada frontal na polia', 'back', '{biceps}', 'Polia alta', 'Puxada vertical para o latíssimo do dorso.', 'Pegada um pouco mais larga que os ombros. Puxe a barra até a parte alta do peito, levando os cotovelos para baixo.', 'Não puxe a barra atrás da nuca.'),
('Barra fixa', 'back', '{biceps,forearms}', 'Barra fixa', 'Puxada com o peso do corpo.', 'Pendure-se com pegada pronada, puxe até o queixo passar a barra e desça controladamente.', 'Use elástico ou máquina assistida se necessário.'),
('Remada curvada com barra', 'back', '{biceps,hamstrings}', 'Barra', 'Remada horizontal livre.', 'Tronco inclinado cerca de 45°, coluna neutra. Puxe a barra em direção ao abdômen.', 'Mantenha a coluna neutra; reduza a carga se arredondar as costas.'),
('Remada unilateral com halter', 'back', '{biceps}', 'Halter e banco', 'Remada com apoio para isolar cada lado.', 'Apoie joelho e mão no banco. Puxe o halter até a lateral do tronco.', 'Evite girar o tronco para ganhar amplitude.'),
('Remada baixa na polia', 'back', '{biceps}', 'Polia baixa', 'Remada sentada com tensão constante.', 'Sente com joelhos levemente flexionados, puxe o triângulo até o abdômen e retorne alongando.', 'Não balance o tronco para puxar.'),
('Remada cavalinho', 'back', '{biceps}', 'Barra T / máquina', 'Remada apoiada com carga elevada.', 'Pés firmes, coluna neutra, puxe as manoplas até o peito.', 'Mantenha o abdômen ativado.'),
('Pulldown com braços estendidos', 'back', '{}', 'Polia alta', 'Isolamento do latíssimo.', 'Com braços quase estendidos, leve a barra até as coxas em arco.', null),
('Levantamento terra', 'back', '{hamstrings,glutes,forearms}', 'Barra', 'Exercício composto de cadeia posterior.', 'Barra sobre o meio do pé, coluna neutra, empurre o chão e estenda quadril e joelhos juntos.', 'Técnica é prioridade: procure orientação profissional antes de usar cargas altas.'),
-- Ombros
('Desenvolvimento com halteres', 'shoulders', '{triceps}', 'Halteres e banco', 'Empurrar vertical para deltoides.', 'Sentado, empurre os halteres acima da cabeça e retorne até a altura das orelhas.', 'Evite arquear excessivamente a lombar.'),
('Desenvolvimento militar com barra', 'shoulders', '{triceps,abs}', 'Barra', 'Empurrar vertical em pé.', 'Barra na altura das clavículas, empurre acima da cabeça mantendo o corpo firme.', 'Contraia glúteos e abdômen para proteger a lombar.'),
('Elevação lateral', 'shoulders', '{}', 'Halteres', 'Isolamento do deltoide lateral.', 'Eleve os halteres lateralmente até a altura dos ombros com cotovelos levemente flexionados.', 'Use cargas que permitam controle, sem impulso.'),
('Elevação frontal', 'shoulders', '{}', 'Halteres / anilha', 'Isolamento do deltoide anterior.', 'Eleve os braços à frente até a altura dos ombros e desça controladamente.', null),
('Crucifixo inverso', 'shoulders', '{back}', 'Halteres / máquina', 'Trabalho do deltoide posterior.', 'Tronco inclinado, abra os braços lateralmente contraindo a parte de trás dos ombros.', null),
('Face pull', 'shoulders', '{back}', 'Polia com corda', 'Deltoide posterior e manguito rotador.', 'Puxe a corda em direção ao rosto separando as mãos e rotacionando externamente.', null),
('Encolhimento com halteres', 'shoulders', '{back}', 'Halteres', 'Trabalho do trapézio superior.', 'Eleve os ombros em direção às orelhas e desça controladamente.', 'Não gire os ombros.'),
-- Bíceps
('Rosca direta com barra', 'biceps', '{forearms}', 'Barra', 'Flexão de cotovelos clássica.', 'Cotovelos junto ao corpo, flexione até a contração e desça controladamente.', 'Evite balançar o tronco.'),
('Rosca alternada com halteres', 'biceps', '{forearms}', 'Halteres', 'Flexão alternada com supinação.', 'Flexione um braço de cada vez girando o punho para cima.', null),
('Rosca martelo', 'biceps', '{forearms}', 'Halteres', 'Pegada neutra com ênfase no braquial e braquiorradial.', 'Palmas voltadas uma para a outra, flexione os cotovelos.', null),
('Rosca Scott', 'biceps', '{}', 'Banco Scott', 'Rosca com apoio para isolar o bíceps.', 'Braços apoiados, flexione e estenda sem travar os cotovelos.', 'Evite estender totalmente com carga alta.'),
('Rosca na polia', 'biceps', '{forearms}', 'Polia baixa', 'Rosca com tensão constante.', 'Cotovelos fixos, flexione puxando a barra da polia.', null),
-- Tríceps
('Tríceps na polia com barra', 'triceps', '{}', 'Polia alta', 'Extensão de cotovelos na polia.', 'Cotovelos junto ao corpo, estenda os braços até o final e retorne controlando.', null),
('Tríceps corda', 'triceps', '{}', 'Polia com corda', 'Extensão com abertura final.', 'Estenda os cotovelos e afaste as pontas da corda no final.', null),
('Tríceps francês', 'triceps', '{}', 'Halter / barra', 'Extensão acima da cabeça.', 'Com o peso atrás da cabeça, estenda os cotovelos mantendo-os apontados para cima.', 'Controle a descida para proteger os cotovelos.'),
('Tríceps testa', 'triceps', '{}', 'Barra W e banco', 'Extensão deitado.', 'Deitado, desça a barra em direção à testa e estenda os cotovelos.', 'Use cargas controláveis.'),
('Mergulho no banco', 'triceps', '{chest,shoulders}', 'Banco', 'Extensão com o peso do corpo.', 'Mãos no banco, desça flexionando os cotovelos e empurre.', 'Evite descer demais se sentir desconforto nos ombros.'),
-- Antebraço
('Rosca de punho', 'forearms', '{}', 'Barra / halteres', 'Flexão de punhos.', 'Antebraços apoiados, flexione os punhos para cima.', null),
('Rosca inversa', 'forearms', '{biceps}', 'Barra', 'Rosca com pegada pronada.', 'Com palmas para baixo, flexione os cotovelos.', null),
('Farmer walk', 'forearms', '{shoulders,abs}', 'Halteres / kettlebells', 'Caminhada carregando peso.', 'Segure os pesos ao lado do corpo e caminhe com postura ereta.', null),
-- Quadríceps
('Agachamento livre', 'quadriceps', '{glutes,hamstrings,abs}', 'Barra e rack', 'Exercício composto fundamental para membros inferiores.', 'Barra apoiada no trapézio, pés na largura dos ombros. Desça mantendo a coluna neutra e suba empurrando o chão.', 'Use as travas de segurança do rack. Profundidade conforme sua mobilidade.'),
('Agachamento goblet', 'quadriceps', '{glutes,abs}', 'Halter / kettlebell', 'Agachamento com carga à frente do corpo.', 'Segure o peso junto ao peito e agache mantendo o tronco ereto.', null),
('Leg press 45°', 'quadriceps', '{glutes,hamstrings}', 'Máquina', 'Empurrar com pernas guiado.', 'Pés na plataforma, desça até onde mantiver a lombar apoiada e empurre.', 'Não trave os joelhos no final e não tire a lombar do encosto.'),
('Cadeira extensora', 'quadriceps', '{}', 'Máquina', 'Isolamento do quadríceps.', 'Estenda os joelhos até o final e desça controladamente.', null),
('Afundo', 'quadriceps', '{glutes,hamstrings}', 'Halteres / peso corporal', 'Exercício unilateral.', 'Dê um passo à frente e desça até ambos os joelhos formarem cerca de 90°.', 'Mantenha o joelho alinhado com o pé.'),
('Agachamento búlgaro', 'quadriceps', '{glutes}', 'Halteres e banco', 'Agachamento unilateral com pé traseiro elevado.', 'Pé de trás no banco, desça controladamente com o tronco estável.', null),
('Hack machine', 'quadriceps', '{glutes}', 'Máquina', 'Agachamento guiado.', 'Costas apoiadas, desça e suba controladamente.', null),
-- Posterior
('Mesa flexora', 'hamstrings', '{calves}', 'Máquina', 'Flexão de joelhos deitado.', 'Flexione os joelhos trazendo o rolo em direção aos glúteos.', null),
('Cadeira flexora', 'hamstrings', '{}', 'Máquina', 'Flexão de joelhos sentado.', 'Flexione os joelhos e retorne controlando.', null),
('Stiff', 'hamstrings', '{glutes,back}', 'Barra / halteres', 'Extensão de quadril com joelhos semiflexionados.', 'Desça o peso próximo às pernas mantendo a coluna neutra e retorne contraindo glúteos.', 'Não arredonde a coluna.'),
('Levantamento terra romeno', 'hamstrings', '{glutes,back}', 'Barra', 'Dobradiça de quadril para posteriores.', 'Empurre o quadril para trás, desça a barra até o meio da canela e retorne.', 'Mantenha a coluna neutra durante todo o movimento.'),
-- Glúteos
('Elevação pélvica', 'glutes', '{hamstrings}', 'Barra e banco', 'Extensão de quadril com ênfase em glúteos.', 'Costas apoiadas no banco, barra sobre o quadril. Eleve o quadril até alinhar com o tronco.', 'Use proteção na barra.'),
('Glúteo na polia', 'glutes', '{}', 'Polia baixa', 'Extensão de quadril unilateral.', 'Com a tornozeleira, estenda o quadril levando a perna para trás.', null),
('Cadeira abdutora', 'glutes', '{}', 'Máquina', 'Abdução de quadril.', 'Afaste as pernas contra a resistência e retorne controlando.', null),
('Ponte de glúteo', 'glutes', '{hamstrings}', 'Peso corporal', 'Extensão de quadril no solo.', 'Deitada(o), pés apoiados, eleve o quadril contraindo os glúteos.', null),
('Coice com caneleira', 'glutes', '{hamstrings}', 'Caneleira', 'Extensão de quadril em quatro apoios.', 'Em quatro apoios, eleve a perna para trás e para cima.', null),
-- Panturrilhas
('Panturrilha em pé', 'calves', '{}', 'Máquina / step', 'Flexão plantar em pé.', 'Eleve os calcanhares o máximo possível e desça alongando.', null),
('Panturrilha sentado', 'calves', '{}', 'Máquina', 'Flexão plantar com joelhos flexionados.', 'Eleve os calcanhares e desça controladamente.', null),
-- Abdômen
('Prancha', 'abs', '{shoulders}', 'Peso corporal', 'Isometria de core.', 'Apoie antebraços e pés, mantenha o corpo alinhado.', 'Não deixe o quadril cair.'),
('Abdominal crunch', 'abs', '{}', 'Peso corporal', 'Flexão de tronco curta.', 'Deitado, eleve os ombros do chão contraindo o abdômen.', 'Não puxe o pescoço com as mãos.'),
('Elevação de pernas', 'abs', '{}', 'Peso corporal / barra', 'Trabalho de abdômen inferior.', 'Eleve as pernas controladamente sem balançar.', null),
('Abdominal na polia', 'abs', '{}', 'Polia alta com corda', 'Flexão de tronco com carga.', 'Ajoelhado, flexione o tronco trazendo os cotovelos em direção às coxas.', null),
('Pallof press', 'abs', '{}', 'Polia / elástico', 'Antirrotação do core.', 'Segure a manopla junto ao peito e estenda os braços resistindo à rotação.', null),
-- Outros
('Esteira', 'other', '{quadriceps,calves}', 'Esteira', 'Cardio.', 'Ajuste velocidade e inclinação conforme o objetivo.', null),
('Bicicleta ergométrica', 'other', '{quadriceps}', 'Bicicleta', 'Cardio de baixo impacto.', 'Ajuste o banco para que o joelho fique levemente flexionado na extensão.', null),
('Burpee', 'other', '{chest,quadriceps,abs}', 'Peso corporal', 'Exercício metabólico.', 'Agache, apoie as mãos, leve os pés para trás, volte e salte.', 'Adapte a intensidade ao seu condicionamento.');
