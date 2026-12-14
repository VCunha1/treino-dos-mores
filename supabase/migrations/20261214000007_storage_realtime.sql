-- =============================================================================
-- 0007 STORAGE (FOTOS DE PERFIL), REALTIME E CONSISTÊNCIA DO CASAL
-- =============================================================================

-- Bucket privado: leitura apenas pelo dono e pelo parceiro vinculado (URLs assinadas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_self_or_partner_folder(p_folder text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v uuid;
begin
  begin
    v := p_folder::uuid;
  exception when others then
    return false;
  end;
  return v = auth.uid() or public.is_partner(v);
end;
$$;

create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_self_or_partner_folder((storage.foldername(name))[1]));
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Se um membro sair do casal por exclusão de conta, o casal é dissolvido
create or replace function public.on_couple_member_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.couples where id = old.couple_id and status = 'active') then
    update public.couples set status = 'dissolved', dissolved_at = now() where id = old.couple_id;
    update public.couple_invitations set status = 'revoked', revoked_at = now()
      where couple_id = old.couple_id and status = 'pending';
    delete from public.couple_members where couple_id = old.couple_id and user_id <> old.user_id;
  end if;
  return old;
end;
$$;
create trigger couple_members_removed after delete on public.couple_members
  for each row execute function public.on_couple_member_removed();
revoke execute on function public.on_couple_member_removed() from public, anon, authenticated;

-- Realtime (postgres_changes respeita a RLS de cada assinante)
alter publication supabase_realtime add table
  public.workout_sessions,
  public.workout_session_participants,
  public.workout_session_exercises,
  public.workout_sets,
  public.shared_session_events,
  public.notifications,
  public.activity_events;

alter table public.workout_sets replica identity full;
alter table public.workout_session_exercises replica identity full;

revoke all on all functions in schema public from anon;
