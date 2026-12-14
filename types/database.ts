
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_events": {
                  Row: {
                    "actor_id": string,"couple_id": string | null,"created_at": string,"event_type": string,"id": string,"payload": NonNullable<Json>,"session_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"couple_id"?: string | null,"created_at"?: string,"event_type": string,"id"?: string,"payload"?: NonNullable<Json>,"session_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string,"couple_id"?: string | null,"created_at"?: string,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"session_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_events_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_events_session_fk"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"context_used": (string)[],"conversation_id": string,"created_at": string,"id": string,"model": string | null,"provider": string | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"context_used"?: (string)[],"conversation_id": string,"created_at"?: string,"id"?: string,"model"?: string | null,"provider"?: string | null,"role": string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"context_used"?: (string)[],"conversation_id"?: string,"created_at"?: string,"id"?: string,"model"?: string | null,"provider"?: string | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_suggestions": {
                  Row: {
                    "applied_changes": Json | null,"changes": NonNullable<Json>,"conversation_id": string | null,"created_at": string,"decided_at": string | null,"id": string,"message_id": string | null,"plan_id": string,"rationale": string | null,"status": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_changes"?: Json | null,"changes": NonNullable<Json>,"conversation_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"id"?: string,"message_id"?: string | null,"plan_id": string,"rationale"?: string | null,"status"?: string,"title": string,"user_id"?: string
                  }
                  Update: {
                    "applied_changes"?: Json | null,"changes"?: NonNullable<Json>,"conversation_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"id"?: string,"message_id"?: string | null,"plan_id"?: string,"rationale"?: string | null,"status"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_suggestions_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "ai_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "workout_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"couple_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"code": string,"couple_id": string,"created_at": string,"expires_at": string,"id": string,"inviter_id": string,"revoked_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code": string,"couple_id": string,"created_at"?: string,"expires_at": string,"id"?: string,"inviter_id": string,"revoked_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code"?: string,"couple_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"inviter_id"?: string,"revoked_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "couple_invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "couple_invitations_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "couple_invitations_inviter_id_fkey"
      columns: ["inviter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"couple_members": {
                  Row: {
                    "couple_id": string,"joined_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couple_id": string,"joined_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "couple_id"?: string,"joined_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "couple_members_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "couple_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"couples": {
                  Row: {
                    "admin_user_id": string | null,"created_at": string,"dissolved_at": string | null,"id": string,"name": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_user_id"?: string | null,"created_at"?: string,"dissolved_at"?: string | null,"id"?: string,"name"?: string | null,"status"?: string
                  }
                  Update: {
                    "admin_user_id"?: string | null,"created_at"?: string,"dissolved_at"?: string | null,"id"?: string,"name"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "couples_admin_user_id_fkey"
      columns: ["admin_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_consent_audit": {
                  Row: {
                    "changed_at": string,"id": string,"new_value": boolean,"permission": string,"previous_value": boolean | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"id"?: string,"new_value": boolean,"permission": string,"previous_value"?: boolean | null,"user_id": string
                  }
                  Update: {
                    "changed_at"?: string,"id"?: string,"new_value"?: boolean,"permission"?: string,"previous_value"?: boolean | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_consent_audit_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_sharing_preferences": {
                  Row: {
                    "allow_ai_usage": boolean,"module_enabled": boolean,"share_energy_summary": boolean,"share_estimated_phase": boolean,"share_next_period_prediction": boolean,"share_symptoms": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_ai_usage"?: boolean,"module_enabled"?: boolean,"share_energy_summary"?: boolean,"share_estimated_phase"?: boolean,"share_next_period_prediction"?: boolean,"share_symptoms"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "allow_ai_usage"?: boolean,"module_enabled"?: boolean,"share_energy_summary"?: boolean,"share_estimated_phase"?: boolean,"share_next_period_prediction"?: boolean,"share_symptoms"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_sharing_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_symptom_logs": {
                  Row: {
                    "created_at": string,"energy_level": number | null,"id": string,"log_date": string,"notes": string | null,"other_symptoms": string | null,"symptoms": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"energy_level"?: number | null,"id"?: string,"log_date": string,"notes"?: string | null,"other_symptoms"?: string | null,"symptoms"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"energy_level"?: number | null,"id"?: string,"log_date"?: string,"notes"?: string | null,"other_symptoms"?: string | null,"symptoms"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_symptom_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exercise_history": {
                  Row: {
                    "best_set_reps": number | null,"estimated_1rm_kg": number | null,"exercise_id": string,"id": string,"max_load_kg": number | null,"performed_at": string,"session_id": string,"total_reps": number,"total_sets": number,"total_volume_kg": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_set_reps"?: number | null,"estimated_1rm_kg"?: number | null,"exercise_id": string,"id"?: string,"max_load_kg"?: number | null,"performed_at": string,"session_id": string,"total_reps": number,"total_sets": number,"total_volume_kg": number,"user_id": string
                  }
                  Update: {
                    "best_set_reps"?: number | null,"estimated_1rm_kg"?: number | null,"exercise_id"?: string,"id"?: string,"max_load_kg"?: number | null,"performed_at"?: string,"session_id"?: string,"total_reps"?: number,"total_sets"?: number,"total_volume_kg"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercise_history_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exercise_history_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exercise_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exercises": {
                  Row: {
                    "created_at": string,"description": string | null,"equipment": string | null,"id": string,"instructions": string | null,"media_url": string | null,"name": string,"owner_id": string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"safety_notes": string | null,"secondary_muscles": (Database["public"]['Enums']["muscle_group"])[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"equipment"?: string | null,"id"?: string,"instructions"?: string | null,"media_url"?: string | null,"name": string,"owner_id"?: string | null,"primary_muscle": Database["public"]['Enums']["muscle_group"],"safety_notes"?: string | null,"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"equipment"?: string | null,"id"?: string,"instructions"?: string | null,"media_url"?: string | null,"name"?: string,"owner_id"?: string | null,"primary_muscle"?: Database["public"]['Enums']["muscle_group"],"safety_notes"?: string | null,"secondary_muscles"?: (Database["public"]['Enums']["muscle_group"])[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercises_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meals": {
                  Row: {
                    "ai_comment": string | null,"ai_description": string | null,"ai_is_food": boolean | null,"ai_items": Json | null,"ai_model": string | null,"ai_status": string,"analyzed_at": string | null,"calories_kcal": number | null,"calories_max": number | null,"calories_min": number | null,"carbs_g": number | null,"created_at": string,"eaten_at": string,"fat_g": number | null,"id": string,"meal_type": string,"note": string | null,"photo_path": string,"protein_g": number | null,"updated_at": string,"user_id": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_comment"?: string | null,"ai_description"?: string | null,"ai_is_food"?: boolean | null,"ai_items"?: Json | null,"ai_model"?: string | null,"ai_status"?: string,"analyzed_at"?: string | null,"calories_kcal"?: number | null,"calories_max"?: number | null,"calories_min"?: number | null,"carbs_g"?: number | null,"created_at"?: string,"eaten_at"?: string,"fat_g"?: number | null,"id"?: string,"meal_type": string,"note"?: string | null,"photo_path": string,"protein_g"?: number | null,"updated_at"?: string,"user_id"?: string,"visibility"?: string
                  }
                  Update: {
                    "ai_comment"?: string | null,"ai_description"?: string | null,"ai_is_food"?: boolean | null,"ai_items"?: Json | null,"ai_model"?: string | null,"ai_status"?: string,"analyzed_at"?: string | null,"calories_kcal"?: number | null,"calories_max"?: number | null,"calories_min"?: number | null,"carbs_g"?: number | null,"created_at"?: string,"eaten_at"?: string,"fat_g"?: number | null,"id"?: string,"meal_type"?: string,"note"?: string | null,"photo_path"?: string,"protein_g"?: number | null,"updated_at"?: string,"user_id"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"menstrual_cycles": {
                  Row: {
                    "created_at": string,"id": string,"notes": string | null,"perceived_regularity": string | null,"period_end": string | null,"period_start": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"notes"?: string | null,"perceived_regularity"?: string | null,"period_end"?: string | null,"period_start": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"notes"?: string | null,"perceived_regularity"?: string | null,"period_end"?: string | null,"period_start"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menstrual_cycles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "couple_updates": boolean,"joint_session_invites": boolean,"partner_exercise_progress": boolean,"partner_meals": boolean,"partner_personal_record": boolean,"partner_workout_finished": boolean,"partner_workout_started": boolean,"plan_changes": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couple_updates"?: boolean,"joint_session_invites"?: boolean,"partner_exercise_progress"?: boolean,"partner_meals"?: boolean,"partner_personal_record"?: boolean,"partner_workout_finished"?: boolean,"partner_workout_started"?: boolean,"plan_changes"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "couple_updates"?: boolean,"joint_session_invites"?: boolean,"partner_exercise_progress"?: boolean,"partner_meals"?: boolean,"partner_personal_record"?: boolean,"partner_workout_finished"?: boolean,"partner_workout_started"?: boolean,"plan_changes"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"body": string | null,"created_at": string,"data": NonNullable<Json>,"dedupe_key": string | null,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_records": {
                  Row: {
                    "achieved_at": string,"exercise_id": string,"id": string,"is_baseline": boolean,"load_kg": number | null,"record_type": string,"reps": number | null,"session_id": string | null,"user_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at"?: string,"exercise_id": string,"id"?: string,"is_baseline"?: boolean,"load_kg"?: number | null,"record_type": string,"reps"?: number | null,"session_id"?: string | null,"user_id": string,"value": number
                  }
                  Update: {
                    "achieved_at"?: string,"exercise_id"?: string,"id"?: string,"is_baseline"?: boolean,"load_kg"?: number | null,"record_type"?: string,"reps"?: number | null,"session_id"?: string | null,"user_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_records_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personal_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_private": {
                  Row: {
                    "birth_date": string | null,"height_cm": number | null,"limitations": string | null,"sex": string | null,"training_level": string | null,"updated_at": string,"user_id": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"height_cm"?: number | null,"limitations"?: string | null,"sex"?: string | null,"training_level"?: string | null,"updated_at"?: string,"user_id": string,"weight_kg"?: number | null
                  }
                  Update: {
                    "birth_date"?: string | null,"height_cm"?: number | null,"limitations"?: string | null,"sex"?: string | null,"training_level"?: string | null,"updated_at"?: string,"user_id"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"onboarding_completed": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"onboarding_completed"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"onboarding_completed"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shared_session_events": {
                  Row: {
                    "client_event_id": string | null,"created_at": string,"event_type": string,"id": string,"payload": NonNullable<Json>,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_event_id"?: string | null,"created_at"?: string,"event_type": string,"id"?: string,"payload"?: NonNullable<Json>,"session_id": string,"user_id"?: string
                  }
                  Update: {
                    "client_event_id"?: string | null,"created_at"?: string,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shared_session_events_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shared_session_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_goals": {
                  Row: {
                    "achieved_at": string | null,"couple_id": string | null,"created_at": string,"deadline": string | null,"description": string | null,"exercise_id": string | null,"id": string,"manual_progress": number | null,"metric": string,"scope": string,"start_date": string,"status": string,"target_value": number,"title": string,"unit": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at"?: string | null,"couple_id"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"exercise_id"?: string | null,"id"?: string,"manual_progress"?: number | null,"metric": string,"scope"?: string,"start_date"?: string,"status"?: string,"target_value": number,"title": string,"unit"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "achieved_at"?: string | null,"couple_id"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"exercise_id"?: string | null,"id"?: string,"manual_progress"?: number | null,"metric"?: string,"scope"?: string,"start_date"?: string,"status"?: string,"target_value"?: number,"title"?: string,"unit"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_goals_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_goals_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_goals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_preferences": {
                  Row: {
                    "available_equipment": (string)[],"default_rest_seconds": number,"preferred_weekdays": (number)[],"session_duration_minutes": number | null,"sound_enabled": boolean,"training_goals": (string)[],"updated_at": string,"user_id": string,"vibration_enabled": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "available_equipment"?: (string)[],"default_rest_seconds"?: number,"preferred_weekdays"?: (number)[],"session_duration_minutes"?: number | null,"sound_enabled"?: boolean,"training_goals"?: (string)[],"updated_at"?: string,"user_id": string,"vibration_enabled"?: boolean
                  }
                  Update: {
                    "available_equipment"?: (string)[],"default_rest_seconds"?: number,"preferred_weekdays"?: (number)[],"session_duration_minutes"?: number | null,"sound_enabled"?: boolean,"training_goals"?: (string)[],"updated_at"?: string,"user_id"?: string,"vibration_enabled"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_sharing_preferences": {
                  Row: {
                    "share_personal_records": boolean,"share_plans": boolean,"share_progress_stats": boolean,"share_workout_activity": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "share_personal_records"?: boolean,"share_plans"?: boolean,"share_progress_stats"?: boolean,"share_workout_activity"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "share_personal_records"?: boolean,"share_plans"?: boolean,"share_progress_stats"?: boolean,"share_workout_activity"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_sharing_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_plan_days": {
                  Row: {
                    "created_at": string,"focus": string | null,"id": string,"name": string,"notes": string | null,"plan_id": string,"position": number,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"focus"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"plan_id": string,"position"?: number,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "created_at"?: string,"focus"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"plan_id"?: string,"position"?: number,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_plan_days_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "workout_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_plan_exercises": {
                  Row: {
                    "created_at": string,"exercise_id": string,"id": string,"initial_load_kg": number | null,"notes": string | null,"objective": string | null,"plan_day_id": string,"position": number,"reps_max": number,"reps_min": number,"rest_seconds": number,"sets": number,"technique": string,"technique_notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exercise_id": string,"id"?: string,"initial_load_kg"?: number | null,"notes"?: string | null,"objective"?: string | null,"plan_day_id": string,"position"?: number,"reps_max"?: number,"reps_min"?: number,"rest_seconds"?: number,"sets"?: number,"technique"?: string,"technique_notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"exercise_id"?: string,"id"?: string,"initial_load_kg"?: number | null,"notes"?: string | null,"objective"?: string | null,"plan_day_id"?: string,"position"?: number,"reps_max"?: number,"reps_min"?: number,"rest_seconds"?: number,"sets"?: number,"technique"?: string,"technique_notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_plan_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_plan_exercises_plan_day_id_fkey"
      columns: ["plan_day_id"]
isOneToOne: false
      referencedRelation: "workout_plan_days"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_plans": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"end_date": string | null,"goal": string | null,"id": string,"owner_id": string,"split_type": string,"start_date": string | null,"status": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"goal"?: string | null,"id"?: string,"owner_id": string,"split_type"?: string,"start_date"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"goal"?: string | null,"id"?: string,"owner_id"?: string,"split_type"?: string,"start_date"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_plans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_plans_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_plans_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_session_exercises": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"exercise_id": string,"id": string,"notes": string | null,"objective": string | null,"participant_id": string,"plan_exercise_id": string | null,"planned_load_kg": number | null,"planned_reps_max": number,"planned_reps_min": number,"planned_sets": number,"position": number,"rest_seconds": number,"session_id": string,"started_at": string | null,"status": string,"technique": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"exercise_id": string,"id"?: string,"notes"?: string | null,"objective"?: string | null,"participant_id": string,"plan_exercise_id"?: string | null,"planned_load_kg"?: number | null,"planned_reps_max"?: number,"planned_reps_min"?: number,"planned_sets"?: number,"position"?: number,"rest_seconds"?: number,"session_id": string,"started_at"?: string | null,"status"?: string,"technique"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"exercise_id"?: string,"id"?: string,"notes"?: string | null,"objective"?: string | null,"participant_id"?: string,"plan_exercise_id"?: string | null,"planned_load_kg"?: number | null,"planned_reps_max"?: number,"planned_reps_min"?: number,"planned_sets"?: number,"position"?: number,"rest_seconds"?: number,"session_id"?: string,"started_at"?: string | null,"status"?: string,"technique"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_session_exercises_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_exercises_participant_id_fkey"
      columns: ["participant_id"]
isOneToOne: false
      referencedRelation: "workout_session_participants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_exercises_plan_exercise_id_fkey"
      columns: ["plan_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_plan_exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_exercises_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_exercises_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_session_participants": {
                  Row: {
                    "created_at": string,"current_exercise_id": string | null,"duration_seconds": number | null,"finished_at": string | null,"id": string,"joined_at": string | null,"last_seen_at": string | null,"plan_day_id": string | null,"rest_duration_seconds": number | null,"rest_ends_at": string | null,"rest_paused_remaining_seconds": number | null,"session_id": string,"state": string,"status": string,"total_reps": number,"total_sets": number,"total_volume_kg": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_exercise_id"?: string | null,"duration_seconds"?: number | null,"finished_at"?: string | null,"id"?: string,"joined_at"?: string | null,"last_seen_at"?: string | null,"plan_day_id"?: string | null,"rest_duration_seconds"?: number | null,"rest_ends_at"?: string | null,"rest_paused_remaining_seconds"?: number | null,"session_id": string,"state"?: string,"status"?: string,"total_reps"?: number,"total_sets"?: number,"total_volume_kg"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"current_exercise_id"?: string | null,"duration_seconds"?: number | null,"finished_at"?: string | null,"id"?: string,"joined_at"?: string | null,"last_seen_at"?: string | null,"plan_day_id"?: string | null,"rest_duration_seconds"?: number | null,"rest_ends_at"?: string | null,"rest_paused_remaining_seconds"?: number | null,"session_id"?: string,"state"?: string,"status"?: string,"total_reps"?: number,"total_sets"?: number,"total_volume_kg"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_session_participants_current_fk"
      columns: ["current_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_session_exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_participants_plan_day_id_fkey"
      columns: ["plan_day_id"]
isOneToOne: false
      referencedRelation: "workout_plan_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_participants_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_session_private_notes": {
                  Row: {
                    "content": string,"session_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string,"session_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"session_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_session_private_notes_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_session_private_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sessions": {
                  Row: {
                    "couple_id": string | null,"created_at": string,"created_by": string,"ended_at": string | null,"id": string,"kind": string,"plan_day_id": string | null,"plan_id": string | null,"shared_timer_duration_seconds": number | null,"shared_timer_ends_at": string | null,"shared_timer_paused_remaining_seconds": number | null,"shared_timer_updated_by": string | null,"started_at": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couple_id"?: string | null,"created_at"?: string,"created_by": string,"ended_at"?: string | null,"id"?: string,"kind": string,"plan_day_id"?: string | null,"plan_id"?: string | null,"shared_timer_duration_seconds"?: number | null,"shared_timer_ends_at"?: string | null,"shared_timer_paused_remaining_seconds"?: number | null,"shared_timer_updated_by"?: string | null,"started_at"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "couple_id"?: string | null,"created_at"?: string,"created_by"?: string,"ended_at"?: string | null,"id"?: string,"kind"?: string,"plan_day_id"?: string | null,"plan_id"?: string | null,"shared_timer_duration_seconds"?: number | null,"shared_timer_ends_at"?: string | null,"shared_timer_paused_remaining_seconds"?: number | null,"shared_timer_updated_by"?: string | null,"started_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sessions_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_plan_day_id_fkey"
      columns: ["plan_day_id"]
isOneToOne: false
      referencedRelation: "workout_plan_days"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "workout_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sessions_shared_timer_updated_by_fkey"
      columns: ["shared_timer_updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sets": {
                  Row: {
                    "completed": boolean,"completed_at": string | null,"created_at": string,"id": string,"load_kg": number | null,"reps": number | null,"session_exercise_id": string,"session_id": string,"set_number": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed"?: boolean,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"load_kg"?: number | null,"reps"?: number | null,"session_exercise_id": string,"session_id": string,"set_number": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed"?: boolean,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"load_kg"?: number | null,"reps"?: number | null,"session_exercise_id"?: string,"session_id"?: string,"set_number"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sets_session_exercise_id_fkey"
      columns: ["session_exercise_id"]
isOneToOne: false
      referencedRelation: "workout_session_exercises"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "workout_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_sets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "abandon_session_participation":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"accept_couple_invitation":
{ Args: { "p_code": string }; Returns: string
                           },
"add_session_exercise":
{ Args: { "p_exercise_id": string,"p_session_id": string,"p_sets"?: number }; Returns: string
                           },
"can_manage_plans_of":
{ Args: { "target": string }; Returns: boolean
                           },
"can_use_exercise":
{ Args: { "p_exercise_id": string }; Returns: boolean
                           },
"can_view_meal_photo":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_view_plans_of":
{ Args: { "target": string }; Returns: boolean
                           },
"copy_plan_day_to_participant":
{ Args: { "p_participant": string,"p_plan_day": string }; Returns: undefined
                           },
"create_couple_invitation":
{ Args: { "p_valid_hours"?: number }; Returns: {
              "accepted_at": string | null,
"accepted_by": string | null,
"code": string,
"couple_id": string,
"created_at": string,
"expires_at": string,
"id": string,
"inviter_id": string,
"revoked_at": string | null,
"status": string
            }
                          SetofOptions: {
        from: "*"
        to: "couple_invitations"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_joint_session":
{ Args: { "p_plan_day_id"?: string,"p_title"?: string }; Returns: string
                           },
"cycle_stats_internal":
{ Args: { "p_today"?: string,"p_user": string }; Returns: Json
                           },
"decide_ai_suggestion":
{ Args: { "p_accept": boolean,"p_edited_changes"?: Json,"p_suggestion_id": string }; Returns: Json
                           },
"decline_joint_session":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"delete_my_cycle_data":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"deliver_notification":
{ Args: { "p_actor": string,"p_body": string,"p_category": string,"p_data": Json,"p_dedupe_key": string,"p_link": string,"p_recipient": string,"p_title": string,"p_type": string }; Returns: undefined
                           },
"duplicate_workout_plan":
{ Args: { "p_new_title"?: string,"p_plan_id": string }; Returns: string
                           },
"emit_activity":
{ Args: { "p_actor": string,"p_payload": Json,"p_session": string,"p_type": string }; Returns: undefined
                           },
"finish_session_participation":
{ Args: { "p_session_id": string }; Returns: Json
                           },
"generate_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_my_cycle_ai_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_cycle_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_partner_cycle_view":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"is_couple_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_partner":
{ Args: { "target": string }; Returns: boolean
                           },
"is_self_or_partner_folder":
{ Args: { "p_folder": string }; Returns: boolean
                           },
"is_session_participant":
{ Args: { "p_session_id": string }; Returns: boolean
                           },
"join_joint_session":
{ Args: { "p_plan_day_id"?: string,"p_session_id": string }; Returns: string
                           },
"last_load_for":
{ Args: { "p_exercise": string,"p_user": string }; Returns: number
                           },
"leave_couple":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"my_couple_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_partner_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"plan_day_owner":
{ Args: { "p_day_id": string }; Returns: string
                           },
"plan_owner":
{ Args: { "p_plan_id": string }; Returns: string
                           },
"preview_couple_invitation":
{ Args: { "p_code": string }; Returns: {
              "expires_at": string,"inviter_name": string,"status": string
            }[]
                           },
"reorder_plan_days":
{ Args: { "p_ordered_ids": (string)[],"p_plan_id": string }; Returns: undefined
                           },
"reorder_plan_exercises":
{ Args: { "p_day_id": string,"p_ordered_ids": (string)[] }; Returns: undefined
                           },
"revoke_couple_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"start_individual_session":
{ Args: { "p_plan_day_id"?: string,"p_title"?: string }; Returns: string
                           },
"transfer_couple_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"user_shares":
{ Args: { "category": string,"target": string }; Returns: boolean
                           },
"valid_cycle_symptoms":
{ Args: { "p": Json }; Returns: boolean
                           }
          }
          Enums: {
            "muscle_group": "chest"|"back"|"shoulders"|"biceps"|"triceps"|"forearms"|"quadriceps"|"hamstrings"|"glutes"|"calves"|"abs"|"other"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "muscle_group": ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "other"]
          }
        }
} as const
