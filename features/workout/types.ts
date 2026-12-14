import type { Database } from "@/types/database";

type T = Database["public"]["Tables"];
export type SessionRow = T["workout_sessions"]["Row"];
export type ParticipantRow = T["workout_session_participants"]["Row"] & { profiles: { display_name: string } | null };
export type SessionExerciseRow = T["workout_session_exercises"]["Row"] & {
  exercises: { name: string; primary_muscle: Database["public"]["Enums"]["muscle_group"]; instructions: string | null; safety_notes: string | null } | null;
};
export type SetRow = T["workout_sets"]["Row"];

export type SessionBundle = {
  session: SessionRow;
  participants: ParticipantRow[];
  exercises: SessionExerciseRow[];
  sets: SetRow[];
};

export const BUNDLE_SELECTS = {
  participants: "*, profiles(display_name)",
  exercises: "*, exercises(name, primary_muscle, instructions, safety_notes)",
} as const;
