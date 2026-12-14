"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SPLIT_LABELS, SPLIT_TEMPLATES } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/utils/errors";

export function CreatePlanDialog({
  owners,
  defaultOwner,
}: {
  owners: { id: string; label: string }[];
  defaultOwner: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [split, setSplit] = useState("ABC");
  const [owner, setOwner] = useState(defaultOwner);
  const [goal, setGoal] = useState("");
  const [saving, setSaving] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 1) return;
    setSaving(true);
    const supabase = getBrowserClient();
    try {
      const { data: plan, error } = await supabase
        .from("workout_plans")
        .insert({ owner_id: owner, title: title.trim().slice(0, 100), split_type: split, goal: goal.trim() || null })
        .select()
        .single();
      if (error) throw error;
      const days = SPLIT_TEMPLATES[split].map((d, i) => ({ plan_id: plan.id, name: d.name, focus: d.focus || null, position: i }));
      const { error: dayErr } = await supabase.from("workout_plan_days").insert(days);
      if (dayErr) throw dayErr;
      toast.success("Planejamento criado.");
      setOpen(false);
      router.push(`/planejamento/${plan.id}`);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Novo</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo planejamento</DialogTitle>
          <DialogDescription>Escolha uma divisão como ponto de partida — dá para mudar tudo depois.</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="grid gap-3">
          <Field label="Nome" htmlFor="plan-title">
            <Input id="plan-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Hipertrofia — ciclo 1" maxLength={100} required autoFocus />
          </Field>
          {owners.length > 1 && (
            <Field label="Para quem" htmlFor="plan-owner">
              <NativeSelect id="plan-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
                {owners.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </NativeSelect>
            </Field>
          )}
          <Field label="Divisão" htmlFor="plan-split">
            <NativeSelect id="plan-split" value={split} onChange={(e) => setSplit(e.target.value)}>
              {Object.entries(SPLIT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Objetivo (opcional)" htmlFor="plan-goal">
            <Input id="plan-goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex.: ganhar força no supino" maxLength={300} />
          </Field>
          <Button type="submit" size="lg" loading={saving}>Criar e editar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
