"use client";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chips";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { MUSCLE_GROUPS, MUSCLE_LABELS, type MuscleGroup } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/utils/errors";
import type { Exercise } from "./types";

const schema = z.object({
  name: z.string().trim().min(2, "Nome muito curto.").max(120),
  equipment: z.string().trim().max(80),
  description: z.string().trim().max(2000),
  instructions: z.string().trim().max(4000),
  safety_notes: z.string().trim().max(2000),
  media_url: z.union([z.literal(""), z.url().startsWith("https://", "Use um link https://")]),
});

export function ExerciseForm({ userId, initial, onSaved }: { userId: string; initial?: Exercise; onSaved: (e: Exercise) => void }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    equipment: initial?.equipment ?? "",
    description: initial?.description ?? "",
    instructions: initial?.instructions ?? "",
    safety_notes: initial?.safety_notes ?? "",
    media_url: initial?.media_url ?? "",
  });
  const [primary, setPrimary] = useState<MuscleGroup>(initial?.primary_muscle ?? "chest");
  const [secondary, setSecondary] = useState<MuscleGroup[]>(initial?.secondary_muscles ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    const payload = {
      name: parsed.data.name,
      equipment: parsed.data.equipment || null,
      description: parsed.data.description || null,
      instructions: parsed.data.instructions || null,
      safety_notes: parsed.data.safety_notes || null,
      media_url: parsed.data.media_url || null,
      primary_muscle: primary,
      secondary_muscles: secondary.filter((m) => m !== primary),
    };
    const supabase = getBrowserClient();
    const res = initial
      ? await supabase.from("exercises").update(payload).eq("id", initial.id).select().single()
      : await supabase.from("exercises").insert({ ...payload, owner_id: userId }).select().single();
    setSaving(false);
    if (res.error) return setError(friendlyError(res.error));
    toast.success(initial ? "Exercício atualizado." : "Exercício criado.");
    onSaved(res.data);
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <Field label="Nome" htmlFor="ex-name"><Input id="ex-name" value={form.name} onChange={set("name")} required maxLength={120} /></Field>
      <Field label="Grupo muscular principal" htmlFor="ex-muscle">
        <NativeSelect id="ex-muscle" value={primary} onChange={(e) => setPrimary(e.target.value as MuscleGroup)}>
          {MUSCLE_GROUPS.map((m) => <option key={m} value={m}>{MUSCLE_LABELS[m]}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Grupos secundários">
        <ChipGroup options={MUSCLE_GROUPS.filter((m) => m !== primary).map((m) => ({ value: m, label: MUSCLE_LABELS[m] }))} value={secondary} onChange={setSecondary} />
      </Field>
      <Field label="Equipamento" htmlFor="ex-eq"><Input id="ex-eq" value={form.equipment} onChange={set("equipment")} maxLength={80} /></Field>
      <Field label="Descrição" htmlFor="ex-desc"><Textarea id="ex-desc" value={form.description} onChange={set("description")} /></Field>
      <Field label="Orientações de execução" htmlFor="ex-inst"><Textarea id="ex-inst" value={form.instructions} onChange={set("instructions")} /></Field>
      <Field label="Observações de segurança" htmlFor="ex-safe"><Textarea id="ex-safe" value={form.safety_notes} onChange={set("safety_notes")} /></Field>
      <Field label="Link de imagem ou vídeo (opcional)" htmlFor="ex-media" hint="Somente links https://">
        <Input id="ex-media" type="url" value={form.media_url} onChange={set("media_url")} placeholder="https://" />
      </Field>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <Button type="submit" loading={saving}>{initial ? "Salvar" : "Criar exercício"}</Button>
    </form>
  );
}
