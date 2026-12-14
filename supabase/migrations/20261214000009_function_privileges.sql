-- =============================================================================
-- 0009 PRIVILÉGIOS DE EXECUÇÃO DAS FUNÇÕES
-- No Postgres, funções novas podem ser executadas por PUBLIC. Revogar só de
-- "anon" não bastava: visitantes sem login ainda conseguiam chamar as RPCs
-- (que já recusavam por falta de auth.uid(), mas a porta deve ficar fechada).
-- Agora só usuários autenticados executam o que a aplicação e a RLS precisam.
-- Funções de trigger não precisam de EXECUTE para disparar.
-- =============================================================================

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on all functions in schema public to service_role;

grant execute on function
  public.my_couple_id(),
  public.my_partner_id(),
  public.is_partner(uuid),
  public.is_couple_admin(),
  public.can_manage_plans_of(uuid),
  public.user_shares(uuid, text),
  public.create_couple_invitation(integer),
  public.preview_couple_invitation(text),
  public.accept_couple_invitation(text),
  public.revoke_couple_invitation(uuid),
  public.leave_couple(),
  public.transfer_couple_admin(),
  public.plan_owner(uuid),
  public.plan_day_owner(uuid),
  public.can_view_plans_of(uuid),
  public.can_use_exercise(uuid),
  public.duplicate_workout_plan(uuid, text),
  public.reorder_plan_exercises(uuid, uuid[]),
  public.reorder_plan_days(uuid, uuid[]),
  public.mark_all_notifications_read(),
  public.is_session_participant(uuid),
  public.start_individual_session(uuid, text),
  public.create_joint_session(uuid, text),
  public.join_joint_session(uuid, uuid),
  public.decline_joint_session(uuid),
  public.add_session_exercise(uuid, uuid, smallint),
  public.finish_session_participation(uuid),
  public.abandon_session_participation(uuid),
  public.decide_ai_suggestion(uuid, boolean, jsonb),
  public.valid_cycle_symptoms(jsonb),
  public.get_my_cycle_overview(),
  public.get_partner_cycle_view(),
  public.get_my_cycle_ai_context(),
  public.delete_my_cycle_data(),
  public.is_self_or_partner_folder(text)
to authenticated;

-- Funções criadas no futuro também começam fechadas para PUBLIC/anon.
alter default privileges in schema public revoke execute on functions from public, anon;
