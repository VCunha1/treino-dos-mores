"use client";
import { useState, useTransition } from "react";
import { ArrowRight, Check, Minus, Pencil, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChangeLine } from "@/services/coach";
import { decideSuggestionAction } from "./actions";

export type SuggestionView = {
  id: string;
  title: string;
  rationale: string | null;
  status: string;
  planTitle: string;
  lines: ChangeLine[];
};

const KIND_ICON = { update: RefreshCw, replace: RefreshCw, add: Plus, remove: Minus } as const;
const EDITABLE = new Set(["sets", "initial_load_kg", "rest_seconds", "reps_min", "reps_max"]);

/** Proposta do AI Coach. Nada muda no planejamento sem aceite explícito. */
export function SuggestionCard({ s }: { s: SuggestionView }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [included, setIncluded] = useState<Record<number, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const pendingStatus = s.status === "pending";

  function decide(accept: boolean, withEdits = false) {
    start(async () => {
      const edits = withEdits
        ? s.lines.map((l) => ({
            index: l.index,
            include: included[l.index] ?? true,
            fields: Object.fromEntries(
              l.details.filter((d) => values[`${l.index}:${d.field}`] !== undefined && EDITABLE.has(d.field))
                .map((d) => {
                  const raw = values[`${l.index}:${d.field}`].replace(",", ".");
                  return [d.field, raw === "" ? null : Number(raw)];
                }),
            ),
          }))
        : undefined;
      const res = await decideSuggestionAction(s.id, accept, edits);
      if (!res.ok) toast.error(res.error);
      else { toast.success(res.message ?? "Pronto."); setEditing(false); }
    });
  }

  return (
    <Card className={cn("grid gap-3 border-primary/40", !pendingStatus && "border-border/60 opacity-90")}>
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{s.title}</p>
          <p className="text-xs text-muted">Proposta para “{s.planTitle}”</p>
        </div>
        {s.status === "applied" && <Badge variant="success"><Check /> Aplicada</Badge>}
        {s.status === "rejected" && <Badge variant="neutral">Recusada</Badge>}
        {pendingStatus && <Badge>Aguardando decisão</Badge>}
      </div>
      {s.rationale && <p className="text-sm text-muted">{s.rationale}</p>}

      <ul className="grid gap-2" aria-label="O que muda">
        {s.lines.map((l) => {
          const Icon = KIND_ICON[l.kind];
          const on = included[l.index] ?? true;
          return (
            <li key={l.index} className={cn("rounded-[var(--radius-md)] border border-border/70 bg-surface p-3", editing && !on && "opacity-50")}>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Icon className={cn("size-4 shrink-0", l.kind === "remove" ? "text-danger" : "text-primary")} />
                <span className="flex-1">{l.title}</span>
                {editing && (
                  <label className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <input type="checkbox" checked={on} onChange={(e) => setIncluded({ ...included, [l.index]: e.target.checked })} className="size-4 accent-[#E5AE36]" />
                    Incluir
                  </label>
                )}
              </div>
              {l.details.length > 0 && (
                <table className="mt-2 w-full text-sm">
                  <tbody>
                    {l.details.map((d) => (
                      <tr key={d.field}>
                        <td className="py-0.5 pr-2 text-muted">{d.label}</td>
                        <td className="py-0.5 text-right tabular-nums">
                          {s.status === "applied" ? (
                            <span className="font-semibold">{d.to}</span>
                          ) : editing && EDITABLE.has(d.field) && on ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-subtle line-through">{d.from}</span>
                              <ArrowRight className="size-3.5 text-subtle" />
                              <Input
                                inputMode="decimal"
                                className="h-8 w-20 text-right"
                                aria-label={`${d.label} em ${l.title}`}
                                value={values[`${l.index}:${d.field}`] ?? d.to.replace("—", "")}
                                onChange={(e) => setValues({ ...values, [`${l.index}:${d.field}`]: e.target.value.replace(/[^\d.,]/g, "") })}
                              />
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-subtle">{d.from}</span>
                              <ArrowRight className="size-3.5 text-subtle" />
                              <span className="font-semibold text-foreground">{d.to}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          );
        })}
      </ul>

      {pendingStatus && (
        <div className="grid gap-2 sm:grid-cols-3">
          {editing ? (
            <>
              <Button onClick={() => decide(true, true)} loading={pending}><Check /> Aplicar edição</Button>
              <Button variant="ghost" onClick={() => { setEditing(false); setValues({}); setIncluded({}); }} disabled={pending}>Cancelar edição</Button>
            </>
          ) : (
            <>
              <ConfirmDialog
                trigger={<Button disabled={pending}><Check /> Aplicar</Button>}
                title="Aplicar estas alterações?"
                description={`O planejamento “${s.planTitle}” será alterado exatamente como mostrado.`}
                confirmLabel="Aplicar"
                destructive={false}
                onConfirm={() => decide(true)}
              />
              <Button variant="secondary" onClick={() => setEditing(true)} disabled={pending}><Pencil /> Editar</Button>
              <Button variant="ghost" onClick={() => decide(false)} disabled={pending}><X /> Recusar</Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
