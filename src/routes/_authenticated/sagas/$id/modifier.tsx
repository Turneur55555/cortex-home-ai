import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookEditor } from "@/components/books/BookEditor";
import { SAGA_PAGE, SagaHeader } from "@/components/sagas/SagaHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBook, useDeleteBooks } from "@/hooks/useBooks";

export const Route = createFileRoute("/_authenticated/sagas/$id/modifier")({
  head: () => ({ meta: [{ title: "Modifier — ICORTEX" }] }),
  component: EditStepPage,
});

function EditStepPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data: row, isLoading } = useBook(id);
  const remove = useDeleteBooks();
  const [confirming, setConfirming] = useState(false);

  return (
    <main className={SAGA_PAGE}>
      <SagaHeader title="Modifier" back={{ to: "/sagas/$id", params: { id } }} />
      {row ? (
        <BookEditor
          book={row}
          onSaved={() => void navigate({ to: "/sagas/$id", params: { id }, replace: true })}
          onDelete={() => setConfirming(true)}
        />
      ) : isLoading ? (
        <Skeleton className="mt-6 h-[420px] w-full rounded-3xl" aria-busy="true" />
      ) : (
        <p className={`mt-6 ${SOFT_TEXT}`}>Cette fiche n'existe plus.</p>
      )}
      {row && confirming && (
        <ConfirmDialog
          title={`Supprimer « ${row.title} » ?`}
          message="Sa note et ton avis partent avec."
          confirmLabel="Supprimer"
          pending={remove.isPending}
          onConfirm={() =>
            remove.mutate([row], {
              onSuccess: () => void navigate({ to: "/sagas", replace: true }),
            })
          }
          onCancel={() => setConfirming(false)}
        />
      )}
    </main>
  );
}
