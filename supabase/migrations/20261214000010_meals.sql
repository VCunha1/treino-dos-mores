-- =============================================================================
-- 0010 REFEIÇÕES DO CASAL
-- Cada pessoa registra as próprias refeições com foto. A IA (no servidor) estima
-- calorias/macros e escreve um comentário bem-humorado.
--  * O dono escolhe se o par vê a refeição (padrão: casal) ou se é só dele.
--  * Os campos da análise da IA só são gravados pelo servidor (service role):
--    o cliente não consegue forjar calorias nem o comentário.
--  * Fotos em bucket privado; o par só lê a foto de refeições compartilhadas.
-- =============================================================================

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  meal_type text not null check (meal_type in ('cafe', 'almoco', 'lanche', 'jantar', 'outro')),
  eaten_at timestamptz not null default now(),
  photo_path text not null check (char_length(photo_path) <= 200),
  note text check (note is null or char_length(note) <= 500),
  visibility text not null default 'couple' check (visibility in ('couple', 'private')),
  -- análise da IA (somente servidor)
  ai_status text not null default 'pending' check (ai_status in ('pending', 'done', 'failed')),
  ai_is_food boolean,
  ai_description text check (ai_description is null or char_length(ai_description) <= 600),
  ai_items jsonb,
  calories_kcal integer check (calories_kcal is null or calories_kcal between 0 and 10000),
  calories_min integer check (calories_min is null or calories_min between 0 and 10000),
  calories_max integer check (calories_max is null or calories_max between 0 and 10000),
  protein_g numeric(6, 1) check (protein_g is null or protein_g between 0 and 1000),
  carbs_g numeric(6, 1) check (carbs_g is null or carbs_g between 0 and 1000),
  fat_g numeric(6, 1) check (fat_g is null or fat_g between 0 and 1000),
  ai_comment text check (ai_comment is null or char_length(ai_comment) <= 600),
  ai_model text,
  analyzed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meals_user_eaten_idx on public.meals (user_id, eaten_at desc);
create trigger meals_updated_at before update on public.meals
  for each row execute function public.set_updated_at();

alter table public.meals enable row level security;

-- A foto precisa estar na pasta do próprio usuário
create policy meals_insert on public.meals for insert to authenticated
  with check (user_id = (select auth.uid())
              and split_part(photo_path, '/', 1) = (select auth.uid())::text);
create policy meals_select on public.meals for select to authenticated
  using (user_id = (select auth.uid())
         or (visibility = 'couple' and public.is_partner(user_id)));
create policy meals_update on public.meals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy meals_delete on public.meals for delete to authenticated
  using (user_id = (select auth.uid()));

-- Privilégios por coluna: o cliente só escreve o que é dele de fato
revoke insert, update on public.meals from anon, authenticated;
grant insert (meal_type, eaten_at, photo_path, note, visibility) on public.meals to authenticated;
grant update (meal_type, eaten_at, note, visibility) on public.meals to authenticated;

-- -----------------------------------------------------------------------------
-- Fotos (bucket privado)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- O par só enxerga a foto quando ela pertence a uma refeição compartilhada
create or replace function public.can_view_meal_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
      or exists (select 1 from public.meals m
                 where m.photo_path = p_name and m.visibility = 'couple' and public.is_partner(m.user_id));
$$;
revoke execute on function public.can_view_meal_photo(text) from public, anon;
grant execute on function public.can_view_meal_photo(text) to authenticated, service_role;

create policy meal_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and public.can_view_meal_photo(name));
create policy meal_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy meal_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- Aviso ao par quando a refeição compartilhada é analisada
-- -----------------------------------------------------------------------------
alter table public.notification_preferences
  add column partner_meals boolean not null default true;

create or replace function public.notify_partner_meal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_partner uuid;
  v_name text;
  v_label text;
begin
  if new.visibility <> 'couple' or new.ai_status <> 'done' or old.ai_status = 'done' then
    return new;
  end if;
  select other.user_id into v_partner
    from public.couple_members me
    join public.couple_members other on other.couple_id = me.couple_id and other.user_id <> me.user_id
    join public.couples c on c.id = me.couple_id and c.status = 'active'
   where me.user_id = new.user_id;
  if v_partner is null then return new; end if;
  select display_name into v_name from public.profiles where id = new.user_id;
  v_label := case new.meal_type when 'cafe' then 'o café da manhã' when 'almoco' then 'o almoço'
                                when 'lanche' then 'um lanche' when 'jantar' then 'o jantar' else 'uma refeição' end;
  perform public.deliver_notification(
    v_partner, new.user_id, 'partner_meals', 'partner_meal',
    coalesce(v_name, 'Seu par') || ' registrou ' || v_label,
    coalesce(left(new.ai_comment, 200), 'Veja o prato e a análise.'),
    '/refeicoes', jsonb_build_object('meal_id', new.id), 'meal:' || new.id::text
  );
  return new;
end;
$$;
revoke execute on function public.notify_partner_meal() from public, anon, authenticated;
create trigger meals_notify_partner after update of ai_status on public.meals
  for each row execute function public.notify_partner_meal();
