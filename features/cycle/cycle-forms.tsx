"use client";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ENERGY, INTENSITY, REGULARITY, SYMPTOMS, SYMPTOM_KEYS, type SymptomKey } from "@/lib/cycle/cycle";
import { cn } from "@/lib/utils";
import {
  deletePeriodAction, deleteSymptomLogAction, savePeriodAction, saveSymptomLogAction,
} from "./actions";

export type LogValue = {
  id?: string;
  log_date: string;
  symptoms: Partial<Record<SymptomKey, 1 | 2 | 3>>;
  other_symptoms: string | null;
  energy_level: number | null;
  notes: string | null;
};

function Segmented<T extends number>({
  value, options, onChange, label,
}: { value: T | null; options: { value: T; label: string }[]; onChange: (v: T | null) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(active ? null : o.value)}
            className={cn(
              "min-h-9 rounded-full border px-3 text-sm transition-colors",
              active ? "border-primary bg-primary/15 font-semibold text-primary" : "border-border bg-surface text-muted hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const INTENSITY_OPTIONS = ([1, 2, 3] as const).map((v) => ({ value: v, label: INTENSITY[v] }));
const ENERGY_OPTIONS = ([1, 2, 3, 4, 5] as const).map((v) => ({ value: v, label: ENERGY[v] }));

const emptyLog = (date: string): LogValue => ({ log_date: date, symptoms: {}, other_symptoms: null, energy_level: null, notes: null });

/** Registro diário de sintomas e disposição (um por dia; salvar de novo substitui). */
export function SymptomLogForm({ today, recent }: { today: string; recent: LogValue[] }) {
  const find = (d: string) => recent.find((l) => l.log_date === d);
  const [v, setV] = useState<LogValue>(() => find(today) ?? emptyLog(today));
  const [pending, start] = useTransition();
  const existing = !!find(v.log_date);

  function setDate(d: string) {
    setV(find(d) ?? { ...emptyLog(d) });
  }
  function setSymptom(k: SymptomKey, i: 1 | 2 | 3 | null) {
    const next = { ...v.symptoms };
    if (i === null) delete next[k];
    else next[k] = i;
    setV({ ...v, symptoms: next, other_symptoms: k === "other" && i === null ? null : v.other_symptoms });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await saveSymptomLogAction({
        log_date: v.log_date,
        symptoms: v.symptoms,
        other_symptoms: v.other_symptoms ?? undefined,
        energy_level: v.energy_level,
        notes: v.notes ?? undefined,
      });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success("Registro salvo.");
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-label="Registro do dia">
      <Field label="Data" htmlFor="log-date" hint={existing ? "Já existe um registro nesta data. Salvar substitui o anterior." : undefined}>
        <Input id="log-date" type="date" value={v.log_date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} required />
      </Field>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">Sintomas</legend>
        {SYMPTOM_KEYS.map((k) => (
          <div key={k} className="grid gap-1.5 sm:grid-cols-[11rem_1fr] sm:items-center">
            <span className="text-sm text-muted">{SYMPTOMS[k]}</span>
            <Segmented label={SYMPTOMS[k]} value={v.symptoms[k] ?? null} options={INTENSITY_OPTIONS} onChange={(i) => setSymptom(k, i)} />
          </div>
        ))}
        {v.symptoms.other && (
          <Field label="Qual outro sintoma?" htmlFor="log-other">
            <Input id="log-other" value={v.other_symptoms ?? ""} maxLength={200} onChange={(e) => setV({ ...v, other_symptoms: e.target.value })} />
          </Field>
        )}
      </fieldset>

      <div className="grid gap-2">
        <span className="text-sm font-medium" id="energy-label">Disposição</span>
        <Segmented label="Disposição" value={v.energy_level} options={ENERGY_OPTIONS} onChange={(e) => setV({ ...v, energy_level: e })} />
      </div>

      <Field label="Observações" htmlFor="log-notes" hint="Privadas: nunca são compartilhadas com seu par nem enviadas ao AI Coach.">
        <Textarea id="log-notes" value={v.notes ?? ""} maxLength={2000} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </Field>

      <Button type="submit" loading={pending}>{existing ? "Atualizar registro" : "Salvar registro"}</Button>
    </form>
  );
}

export type PeriodValue = {
  id?: string;
  period_start: string;
  period_end: string | null;
  perceived_regularity: "regular" | "irregular" | "unsure" | null;
  notes: string | null;
};

function PeriodDialog({ open, onOpenChange, initial, today }: { open: boolean; onOpenChange: (o: boolean) => void; initial: PeriodValue; today: string }) {
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const editing = !!initial.id;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await savePeriodAction(initial.id ?? null, {
        period_start: v.period_start,
        period_end: v.period_end || null,
        perceived_regularity: v.perceived_regularity,
        notes: v.notes ?? undefined,
      });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(editing ? "Registro atualizado." : "Menstruação registrada.");
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar menstruação" : "Registrar menstruação"}</DialogTitle>
          <DialogDescription>Se ainda não terminou, deixe a data de fim em branco e edite depois.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início" htmlFor="period-start">
              <Input id="period-start" type="date" value={v.period_start} max={today} onChange={(e) => setV({ ...v, period_start: e.target.value })} required />
            </Field>
            <Field label="Fim (opcional)" htmlFor="period-end">
              <Input id="period-end" type="date" value={v.period_end ?? ""} min={v.period_start} max={today} onChange={(e) => setV({ ...v, period_end: e.target.value || null })} />
            </Field>
          </div>
          <Field label="Como você percebe seu ciclo?" htmlFor="period-regularity">
            <NativeSelect
              id="period-regularity"
              value={v.perceived_regularity ?? ""}
              onChange={(e) => setV({ ...v, perceived_regularity: (e.target.value || null) as PeriodValue["perceived_regularity"] })}
            >
              <option value="">Prefiro não informar</option>
              {Object.entries(REGULARITY).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Observações" htmlFor="period-notes" hint="Privadas: nunca são compartilhadas nem enviadas à IA.">
            <Textarea id="period-notes" value={v.notes ?? ""} maxLength={2000} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </Field>
          <Button type="submit" loading={pending}>{editing ? "Salvar alterações" : "Registrar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddPeriodButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} size="sm"><Plus /> Registrar menstruação</Button>
      {open && (
        <PeriodDialog open onOpenChange={setOpen} today={today} initial={{ period_start: today, period_end: null, perceived_regularity: null, notes: null }} />
      )}
    </>
  );
}

export function PeriodActions({ period, today }: { period: PeriodValue; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex shrink-0 gap-1">
      <Button variant="ghost" size="icon-sm" aria-label="Editar registro" onClick={() => setOpen(true)}><Pencil /></Button>
      {open && <PeriodDialog open onOpenChange={setOpen} today={today} initial={period} />}
      <ConfirmDialog
        trigger={<Button variant="ghost" size="icon-sm" aria-label="Excluir registro"><Trash2 /></Button>}
        title="Excluir registro?"
        description="Este registro de menstruação será excluído permanentemente e as estimativas serão recalculadas."
        confirmLabel="Excluir"
        onConfirm={async () => {
          const res = await deletePeriodAction(period.id!);
          if (res.ok) toast.success("Registro excluído.");
          else toast.error(res.error);
        }}
      />
    </div>
  );
}

export function DeleteLogButton({ id }: { id: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="ghost" size="icon-sm" aria-label="Excluir registro do dia"><Trash2 /></Button>}
      title="Excluir registro do dia?"
      description="Sintomas, disposição e observações desta data serão excluídos permanentemente."
      confirmLabel="Excluir"
      onConfirm={async () => {
        const res = await deleteSymptomLogAction(id);
        if (res.ok) toast.success("Registro excluído.");
        else toast.error(res.error);
      }}
    />
  );
}
