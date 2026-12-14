import "server-only";
import { addDays } from "@/lib/stats/metrics";
import { aiStatus } from "@/lib/ai/provider";
import type { MealType } from "@/lib/ai/meal";
import { createClient } from "@/lib/supabase/server";
import { dateSP, todayISO } from "@/utils/format";
import { getViewer } from "./viewer";

export type MealItem = { name: string; portion: string; calories_kcal: number };
export type MealView = {
  id: string;
  mine: boolean;
  authorName: string;
  authorAvatar: string | null;
  mealType: MealType;
  eatenAt: string;
  day: string;
  note: string | null;
  visibility: "couple" | "private";
  photoUrl: string | null;
  aiStatus: "pending" | "done" | "failed";
  isFood: boolean | null;
  description: string | null;
  items: MealItem[];
  kcal: number | null;
  kcalMin: number | null;
  kcalMax: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  comment: string | null;
};

export const MEAL_DAYS = 14;

/** Refeições do usuário e as compartilhadas pelo par (a RLS decide o que é visível). */
export async function getMealsPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const since = addDays(todayISO(), -(MEAL_DAYS - 1));
  const { data } = await supabase
    .from("meals")
    .select("id, user_id, meal_type, eaten_at, note, visibility, photo_path, ai_status, ai_is_food, ai_description, ai_items, calories_kcal, calories_min, calories_max, protein_g, carbs_g, fat_g, ai_comment")
    .gte("eaten_at", `${since}T00:00:00-03:00`)
    .order("eaten_at", { ascending: false })
    .limit(200);
  const rows = data ?? [];

  const signed = new Map<string, string>();
  if (rows.length) {
    const { data: urls } = await supabase.storage.from("meal-photos").createSignedUrls(rows.map((r) => r.photo_path), 60 * 60);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }

  const partner = viewer.couple?.partner ?? null;
  const num = (v: number | string | null) => (v === null ? null : Number(v));
  const meals: MealView[] = rows.map((r) => {
    const mine = r.user_id === viewer.id;
    return {
      id: r.id,
      mine,
      authorName: mine ? viewer.displayName : partner?.displayName ?? "Seu par",
      authorAvatar: mine ? viewer.avatarUrl : partner?.avatarUrl ?? null,
      mealType: r.meal_type as MealType,
      eatenAt: r.eaten_at,
      day: dateSP(r.eaten_at),
      note: r.note,
      visibility: r.visibility as "couple" | "private",
      photoUrl: signed.get(r.photo_path) ?? null,
      aiStatus: r.ai_status as MealView["aiStatus"],
      isFood: r.ai_is_food,
      description: r.ai_description,
      items: Array.isArray(r.ai_items) ? (r.ai_items as MealItem[]) : [],
      kcal: r.calories_kcal,
      kcalMin: r.calories_min,
      kcalMax: r.calories_max,
      protein: num(r.protein_g),
      carbs: num(r.carbs_g),
      fat: num(r.fat_g),
      comment: r.ai_comment,
    };
  });

  const today = todayISO();
  const totalFor = (mine: boolean) => {
    const list = meals.filter((m) => m.day === today && m.mine === mine && m.aiStatus === "done");
    return { kcal: list.reduce((s, m) => s + (m.kcal ?? 0), 0), count: meals.filter((m) => m.day === today && m.mine === mine).length };
  };

  return {
    viewer,
    partner,
    meals,
    today,
    totals: { me: totalFor(true), partner: partner ? totalFor(false) : null },
    ai: aiStatus(),
  };
}
