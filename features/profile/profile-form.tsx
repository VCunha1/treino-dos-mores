"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ChipGroup } from "@/components/ui/chips";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EQUIPMENT_OPTIONS, TRAINING_GOALS, TRAINING_LEVEL_LABELS, WEEKDAYS } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/utils/errors";
import type { Database } from "@/types/database";

type Private = Database["public"]["Tables"]["profile_private"]["Row"];
type Prefs = Database["public"]["Tables"]["user_preferences"]["Row"];

export type ProfileFormData = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  private: Private;
  prefs: Prefs;
};

const schema = z.object({
  displayName: z.string().trim().min(2, "Informe seu nome (mínimo 2 letras).").max(80),
  height: z.number().min(50).max(260).nullable(),
  weight: z.number().min(20).max(400).nullable(),
  duration: z.number().int().min(10).max(300).nullable(),
  rest: z.number().int().min(0).max(900),
});

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function ProfileForm({ data, mode }: { data: ProfileFormData; mode: "onboarding" | "settings" }) {
  const router = useRouter();
  const supabase = getBrowserClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(data.avatarUrl);
  const [name, setName] = useState(data.displayName.replace(/^\[TESTE\]\s*/, "") ? data.displayName : "");
  const [birthDate, setBirthDate] = useState(data.private.birth_date ?? "");
  const [sex, setSex] = useState(data.private.sex ?? "");
  const [height, setHeight] = useState(data.private.height_cm?.toString() ?? "");
  const [weight, setWeight] = useState(data.private.weight_kg?.toString() ?? "");
  const [level, setLevel] = useState(data.private.training_level ?? "");
  const [limitations, setLimitations] = useState(data.private.limitations ?? "");
  const [goals, setGoals] = useState<string[]>(data.prefs.training_goals);
  const [equipment, setEquipment] = useState<string[]>(data.prefs.available_equipment);
  const [weekdays, setWeekdays] = useState<number[]>(data.prefs.preferred_weekdays);
  const [duration, setDuration] = useState(data.prefs.session_duration_minutes?.toString() ?? "");
  const [rest, setRest] = useState(String(data.prefs.default_rest_seconds));
  const [sound, setSound] = useState(data.prefs.sound_enabled);
  const [vibration, setVibration] = useState(data.prefs.vibration_enabled);
  const [error, setError] = useState<string | null>(null);

  async function uploadAvatar(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast.error("Use uma imagem JPG, PNG ou WEBP.");
    if (file.size > 5 * 1024 * 1024) return toast.error("A imagem deve ter no máximo 5 MB.");
    setUploading(true);
    try {
      const ext = file.type.split("/")[1];
      const path = `${data.userId}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: old } = await supabase.from("profiles").select("avatar_path").eq("id", data.userId).single();
      const { error: profErr } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", data.userId);
      if (profErr) throw profErr;
      if (old?.avatar_path && old.avatar_path !== path) await supabase.storage.from("avatars").remove([old.avatar_path]);
      const { data: signed } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
      setAvatarUrl(signed?.signedUrl ?? null);
      toast.success("Foto atualizada.");
      router.refresh();
    } catch (e) {
      toast.error(friendlyError(e, "Não foi possível enviar a foto."));
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = schema.safeParse({ displayName: name, height: num(height), weight: num(weight), duration: num(duration), rest: Number(rest) });
    if (!parsed.success) {
      setError(parsed.error.issues[0].path[0] === "displayName" ? parsed.error.issues[0].message : "Revise os valores numéricos informados.");
      return;
    }
    setSaving(true);
    try {
      const results = await Promise.all([
        supabase.from("profiles").update({
          display_name: parsed.data.displayName,
          ...(mode === "onboarding" ? { onboarding_completed: true } : {}),
        }).eq("id", data.userId),
        supabase.from("profile_private").update({
          birth_date: birthDate || null,
          sex: sex || null,
          height_cm: parsed.data.height,
          weight_kg: parsed.data.weight,
          training_level: level || null,
          limitations: limitations.trim() || null,
        }).eq("user_id", data.userId),
        supabase.from("user_preferences").update({
          training_goals: goals,
          available_equipment: equipment,
          preferred_weekdays: weekdays,
          session_duration_minutes: parsed.data.duration,
          default_rest_seconds: parsed.data.rest,
          sound_enabled: sound,
          vibration_enabled: vibration,
        }).eq("user_id", data.userId),
      ]);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      toast.success(mode === "onboarding" ? "Perfil pronto! Bora treinar." : "Perfil atualizado.");
      if (mode === "onboarding") router.push("/casal?boas-vindas=1");
      else router.refresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <Card className="flex items-center gap-4">
        <div className="relative">
          <Avatar name={name} url={avatarUrl} size={72} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
            aria-label="Alterar foto de perfil"
            disabled={uploading}
          >
            <Camera className="size-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} />
        </div>
        <Field label="Nome" htmlFor="displayName" className="flex-1">
          <Input id="displayName" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
      </Card>

      <Card className="grid gap-4">
        <div>
          <CardTitle>Objetivos e preferências</CardTitle>
          <CardDescription>Usados no planejamento e pelo AI Coach.</CardDescription>
        </div>
        <Field label="Objetivos">
          <ChipGroup options={Object.entries(TRAINING_GOALS).map(([value, label]) => ({ value, label }))} value={goals} onChange={setGoals} ariaLabel="Objetivos" />
        </Field>
        <Field label="Equipamentos disponíveis">
          <ChipGroup options={EQUIPMENT_OPTIONS.map((e) => ({ value: e, label: e }))} value={equipment} onChange={setEquipment} ariaLabel="Equipamentos" />
        </Field>
        <Field label="Dias preferidos">
          <ChipGroup options={WEEKDAYS.map((label, value) => ({ value, label }))} value={weekdays} onChange={setWeekdays} ariaLabel="Dias preferidos" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Duração do treino (min)" htmlFor="duration">
            <Input id="duration" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="60" />
          </Field>
          <Field label="Descanso padrão (s)" htmlFor="rest">
            <Input id="rest" inputMode="numeric" value={rest} onChange={(e) => setRest(e.target.value)} />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-sm font-medium">Som ao fim do descanso</p><p className="text-xs text-subtle">Toca um aviso sonoro quando o temporizador terminar.</p></div>
          <Switch checked={sound} onCheckedChange={setSound} aria-label="Som ao fim do descanso" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-sm font-medium">Vibração</p><p className="text-xs text-subtle">Em celulares compatíveis.</p></div>
          <Switch checked={vibration} onCheckedChange={setVibration} aria-label="Vibração" />
        </div>
      </Card>

      <Card className="grid gap-4">
        <div>
          <CardTitle>Informações físicas</CardTitle>
          <CardDescription>Opcionais e privadas: só você vê. Nem o seu par tem acesso.</CardDescription>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nascimento" htmlFor="birth"><Input id="birth" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></Field>
          <Field label="Sexo" htmlFor="sex">
            <NativeSelect id="sex" value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">Não informar</option>
              <option value="female">Feminino</option>
              <option value="male">Masculino</option>
              <option value="other">Outro</option>
              <option value="prefer_not_to_say">Prefiro não dizer</option>
            </NativeSelect>
          </Field>
          <Field label="Altura (cm)" htmlFor="height"><Input id="height" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} /></Field>
          <Field label="Peso (kg)" htmlFor="weight"><Input id="weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        </div>
        <Field label="Nível de treino" htmlFor="level">
          <NativeSelect id="level" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Não informar</option>
            {Object.entries(TRAINING_LEVEL_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Limitações ou observações" htmlFor="limitations" hint="Ex.: desconforto no ombro direito. O AI Coach considera, mas não faz diagnósticos.">
          <Textarea id="limitations" value={limitations} onChange={(e) => setLimitations(e.target.value)} maxLength={2000} />
        </Field>
      </Card>

      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <Button type="submit" size="lg" loading={saving} className="sticky bottom-24 lg:bottom-4">
        {mode === "onboarding" ? "Concluir perfil" : "Salvar alterações"}
      </Button>
    </form>
  );
}
