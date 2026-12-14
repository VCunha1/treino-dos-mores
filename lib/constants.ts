import type { Database } from "@/types/database";

export type MuscleGroup = Database["public"]["Enums"]["muscle_group"];

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: "Peitoral",
  back: "Costas",
  shoulders: "Ombros",
  biceps: "Bíceps",
  triceps: "Tríceps",
  forearms: "Antebraço",
  quadriceps: "Quadríceps",
  hamstrings: "Posterior de coxa",
  glutes: "Glúteos",
  calves: "Panturrilhas",
  abs: "Abdômen",
  other: "Outros",
};
export const MUSCLE_GROUPS = Object.keys(MUSCLE_LABELS) as MuscleGroup[];

export const SPLIT_LABELS: Record<string, string> = {
  ABC: "ABC",
  ABCD: "ABCD",
  ABCDE: "ABCDE",
  UPPER_LOWER: "Upper / Lower",
  PPL: "Push / Pull / Legs",
  FULL_BODY: "Full Body",
  CUSTOM: "Personalizada",
};

/** Dias sugeridos ao criar uma divisão (o usuário pode alterar tudo). */
export const SPLIT_TEMPLATES: Record<string, { name: string; focus: string }[]> = {
  ABC: [
    { name: "Treino A", focus: "Peito, ombros e tríceps" },
    { name: "Treino B", focus: "Costas e bíceps" },
    { name: "Treino C", focus: "Pernas e glúteos" },
  ],
  ABCD: [
    { name: "Treino A", focus: "Peito e tríceps" },
    { name: "Treino B", focus: "Costas e bíceps" },
    { name: "Treino C", focus: "Pernas" },
    { name: "Treino D", focus: "Ombros e abdômen" },
  ],
  ABCDE: [
    { name: "Treino A", focus: "Peito" },
    { name: "Treino B", focus: "Costas" },
    { name: "Treino C", focus: "Pernas" },
    { name: "Treino D", focus: "Ombros" },
    { name: "Treino E", focus: "Braços e abdômen" },
  ],
  UPPER_LOWER: [
    { name: "Upper", focus: "Membros superiores" },
    { name: "Lower", focus: "Membros inferiores" },
  ],
  PPL: [
    { name: "Push", focus: "Peito, ombros e tríceps" },
    { name: "Pull", focus: "Costas e bíceps" },
    { name: "Legs", focus: "Pernas e glúteos" },
  ],
  FULL_BODY: [{ name: "Full Body", focus: "Corpo inteiro" }],
  CUSTOM: [{ name: "Dia 1", focus: "" }],
};

export const TECHNIQUE_LABELS: Record<string, string> = {
  none: "Nenhuma",
  drop_set: "Drop-set",
  rest_pause: "Rest-pause",
  bi_set: "Bi-set",
  tri_set: "Tri-set",
  super_set: "Super-set",
  pyramid: "Pirâmide",
  reverse_pyramid: "Pirâmide inversa",
  cluster: "Cluster",
  isometry: "Isometria",
  negative: "Negativa",
  custom: "Personalizada",
};

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const WEEKDAYS_LONG = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export const TRAINING_GOALS: Record<string, string> = {
  hypertrophy: "Hipertrofia",
  strength: "Força",
  fat_loss: "Emagrecimento",
  conditioning: "Condicionamento",
  health: "Saúde e bem-estar",
  mobility: "Mobilidade",
};

export const EQUIPMENT_OPTIONS = [
  "Academia completa", "Halteres", "Barra e anilhas", "Máquinas", "Polias", "Kettlebell", "Elásticos", "Peso corporal",
];

export const TRAINING_LEVEL_LABELS: Record<string, string> = {
  beginner: "Iniciante",
  intermediate: "Intermediário",
  advanced: "Avançado",
};

export const PARTICIPANT_STATE_LABELS: Record<string, string> = {
  waiting: "Aguardando",
  executing: "Executando",
  set_done: "Série concluída",
  resting: "Descansando",
  exercise_done: "Exercício concluído",
  finished: "Treino finalizado",
};

export const SYMPTOM_LABELS: Record<string, string> = {
  cramps: "Cólicas",
  lower_back_pain: "Dor lombar",
  bloating: "Inchaço",
  headache: "Dor de cabeça",
  fatigue: "Cansaço",
  breast_tenderness: "Sensibilidade mamária",
  mood_changes: "Alterações de humor",
  other: "Outros",
};
export const SYMPTOM_KEYS = Object.keys(SYMPTOM_LABELS);
export const INTENSITY_LABELS = ["", "Leve", "Moderada", "Intensa"];
export const ENERGY_LABELS = ["", "Muito baixa", "Baixa", "Moderada", "Boa", "Ótima"];
