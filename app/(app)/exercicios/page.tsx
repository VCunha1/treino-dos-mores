import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ExerciseLibrary } from "@/features/exercises/exercise-library";
import { getViewer } from "@/services/viewer";

export const metadata: Metadata = { title: "Exercícios" };

export default async function Page() {
  const viewer = await getViewer();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Biblioteca" title="Exercícios" description="Orientações de execução, segurança e exercícios personalizados." />
      <ExerciseLibrary userId={viewer.id} />
    </div>
  );
}
