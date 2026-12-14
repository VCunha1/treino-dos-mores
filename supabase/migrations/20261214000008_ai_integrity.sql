-- =============================================================================
-- 0008 INTEGRIDADE DO AI COACH
-- Respostas da IA e sugestões são gravadas SOMENTE pelo servidor (service role),
-- depois de validar dono, planejamento e operações. O cliente não consegue
-- forjar mensagens "do assistente" nem sugestões.
-- =============================================================================

drop policy if exists ai_messages_insert on public.ai_messages;
create policy ai_messages_insert on public.ai_messages for insert to authenticated
  with check (user_id = (select auth.uid())
              and role = 'user'
              and provider is null and model is null
              and exists (select 1 from public.ai_conversations c
                          where c.id = conversation_id and c.user_id = (select auth.uid())));

drop policy if exists ai_suggestions_insert on public.ai_suggestions;
revoke insert on public.ai_suggestions from anon, authenticated;

-- Defesa em profundidade: mesmo gravada pelo servidor, a sugestão precisa ser de
-- um planejamento do próprio usuário.
create or replace function public.ai_suggestions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.plan_owner(new.plan_id) is distinct from new.user_id then
    raise exception 'Sugestões só podem ser feitas para planejamentos do próprio usuário.' using errcode = '42501';
  end if;
  if jsonb_typeof(new.changes -> 'operations') <> 'array' then
    raise exception 'Formato de alterações inválido.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function public.ai_suggestions_guard() from public, anon, authenticated;
create trigger ai_suggestions_guard before insert on public.ai_suggestions
  for each row execute function public.ai_suggestions_guard();
