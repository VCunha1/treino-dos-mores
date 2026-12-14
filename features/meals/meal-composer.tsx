"use client";
import { useRef, useState } from "react";
import { Camera, ImagePlus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chips";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MEAL_TYPES, mealTypeForHour, type MealType } from "@/lib/ai/meal";
import { getBrowserClient } from "@/lib/supabase/client";
import { createMealAction } from "./actions";
import { compressImage } from "./image";

type Stage = "idle" | "uploading" | "analyzing";

export function MealComposer({ userId, partnerName, aiReady }: { userId: string; partnerName: string | null; aiReady: boolean }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(() => mealTypeForHour(new Date().getHours()));
  const [note, setNote] = useState("");
  const [shared, setShared] = useState(true);
  const [stage, setStage] = useState<Stage>("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = stage !== "idle";

  function reset() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setNote("");
    setMealType(mealTypeForHour(new Date().getHours()));
  }

  function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/") && !/\.(heic|heif)$/i.test(f.name)) return toast.error("Escolha uma foto.");
    if (f.size > 25 * 1024 * 1024) return toast.error("Foto muito grande (máx. 25 MB).");
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!file || busy) return;
    const supabase = getBrowserClient();
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    setStage("uploading");
    try {
      let blob: Blob;
      try {
        blob = await compressImage(file);
      } catch {
        toast.error("Não foi possível ler essa foto. Tente outra.");
        return;
      }
      const { error: upErr } = await supabase.storage.from("meal-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (upErr) {
        toast.error("Não foi possível enviar a foto. Verifique sua conexão.");
        return;
      }
      setStage("analyzing");
      let res: Awaited<ReturnType<typeof createMealAction>>;
      try {
        res = await createMealAction({ photoPath: path, mealType, note: note.trim() || null, visibility: shared || !partnerName ? "couple" : "private" });
      } catch {
        // Pode ter sido salva no servidor: não apaga a foto; a lista mostra o estado real.
        toast.error("A conexão caiu durante a análise. Confira a lista e, se precisar, analise de novo.");
        setOpen(false);
        reset();
        return;
      }
      if (!res.ok) {
        // A refeição não foi criada: a foto enviada não deve ficar órfã
        await supabase.storage.from("meal-photos").remove([path]);
        toast.error(res.error);
        return;
      }
      if (res.data?.analysisError) toast.warning(`Refeição salva, mas sem análise: ${res.data.analysisError}`);
      else toast.success("Refeição registrada!");
      setOpen(false);
      reset();
    } finally {
      setStage("idle");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) { setOpen(o); if (!o) reset(); } }}>
      <Button size="lg" className="w-full sm:w-auto" onClick={() => setOpen(true)}>
        <Camera /> Registrar refeição
      </Button>
      <DialogContent aria-describedby="meal-composer-desc">
        <DialogHeader>
          <DialogTitle>Nova refeição</DialogTitle>
          <DialogDescription id="meal-composer-desc">
            {aiReady ? "Tire ou escolha uma foto do prato. A IA estima as calorias e ainda comenta." : "Tire ou escolha uma foto do prato."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Foto da refeição"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[var(--radius-lg)] border border-dashed border-border bg-card text-muted transition-colors hover:border-primary/60"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:)
              <img src={preview} alt="Prévia da refeição" className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-2 text-sm">
                <ImagePlus className="size-8 text-primary" />
                Toque para tirar ou escolher a foto
              </span>
            )}
          </button>
          {preview && !busy && (
            <Button type="button" variant="ghost" size="sm" className="-mt-2 justify-self-center" onClick={() => inputRef.current?.click()}>
              Trocar foto
            </Button>
          )}

          <Field label="Refeição">
            <ChipGroup
              ariaLabel="Tipo de refeição"
              multiple={false}
              options={Object.entries(MEAL_TYPES).map(([value, label]) => ({ value: value as MealType, label }))}
              value={[mealType]}
              onChange={(v) => v[0] && setMealType(v[0])}
            />
          </Field>

          <Field label="Observação (opcional)" htmlFor="meal-note" hint="Ajuda a IA: quantidade, ingredientes, onde comeu…">
            <Textarea id="meal-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Ex.: 2 conchas de feijão, frango grelhado" />
          </Field>

          {partnerName && (
            <label className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border p-3 text-sm">
              <span>
                <span className="block font-medium">Mostrar para {partnerName}</span>
                <span className="block text-xs text-muted">Desligado: só você vê esta refeição.</span>
              </span>
              <Switch checked={shared} onCheckedChange={setShared} aria-label={`Mostrar para ${partnerName}`} />
            </label>
          )}

          <Button size="lg" onClick={submit} disabled={!file} loading={busy}>
            {stage === "uploading" ? "Enviando foto…" : stage === "analyzing" ? (aiReady ? "A IA está olhando seu prato…" : "Salvando…") : <><Sparkles /> {aiReady ? "Salvar e analisar" : "Salvar"}</>}
          </Button>
          {stage === "analyzing" && aiReady && <p className="-mt-2 text-center text-xs text-muted">Leva uns segundos. Não feche esta tela.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
