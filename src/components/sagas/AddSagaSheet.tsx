import { useState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { StatusSegmented } from "@/components/books/StatusSegmented";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useMarkSteps } from "@/hooks/useBooks";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useSagaSteps } from "@/hooks/useSagaSearch";
import { KIND_WORDS } from "@/lib/books/kinds";
import { rowOfStep, sagaId, sagaPath, statusPatch } from "@/lib/books/sagas";
import type { Book, BookStatus, SagaHit } from "@/lib/books/types";
import { cn } from "@/lib/utils";

const STEP_BUTTON =
  "flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.09] active:scale-95 disabled:opacity-30";

/** Où en es-tu ? Ce qui est fini est coché, la suite attend ; le reste viendra de la source. */
export function AddSagaSheet({
  hit,
  rows,
  onClose,
  onAdded,
}: {
  hit: SagaHit | null;
  rows: readonly Book[];
  onClose: () => void;
  onAdded: (hit: SagaHit) => void;
}) {
  const today = useLocalToday();
  const mark = useMarkSteps();
  const id = hit?.isSaga ? sagaId(hit.kind, hit.title) : undefined;
  const online = useSagaSteps(id, hit ?? undefined);
  const [done, setDone] = useState(0);
  const [status, setStatus] = useState<BookStatus>("to_read");

  const known = hit && rows.some((row) => isSame(row, hit));
  const saga = hit && { key: id ?? "", ...hit, rows: [] };
  const path = saga ? sagaPath(saga, online.data?.length ? online.data : hit.steps, today) : [];
  const released = path.filter(({ state }) => state !== "upcoming");
  const isLoading = Boolean(hit?.isSaga) && online.isPending && !online.data;
  const words = KIND_WORDS[hit?.kind ?? "book"];

  const add = () => {
    if (!hit || !saga) return;
    const finished = released.slice(0, done);
    const next = path[done];
    const creates = hit.isSaga
      ? [
          ...finished.map((step) => ({
            ...rowOfStep(saga, step, "read"),
            ...statusPatch(null, "read"),
          })),
          ...(next ? [rowOfStep(saga, next, "to_read")] : []),
        ]
      : [
          {
            ...rowOfStep(saga, { ...path[0], released: hit.steps[0].released }, status),
            series: null,
            volume: null,
            ...statusPatch(null, status, status === "reading" ? today : undefined),
          },
        ];
    mark.mutate({ updates: [], creates }, { onSuccess: () => onAdded(hit) });
  };

  return (
    <DragSheet
      open={hit !== null}
      title={hit?.title ?? ""}
      subtitle={hit?.author ?? undefined}
      onClose={onClose}
    >
      {hit && (
        <div className="flex flex-col items-center gap-4 pb-2">
          <div className="w-24">
            <BookCover src={hit.coverUrl} title={hit.title} />
          </div>

          {known ? (
            <p className={`text-center ${SOFT_TEXT}`}>Tu l'as déjà dans tes sagas.</p>
          ) : isLoading ? (
            <Loader2 aria-label="Je compte" className="my-6 h-6 w-6 animate-spin" />
          ) : hit.isSaga && path.length === 0 ? (
            <p className={`text-center ${SOFT_TEXT}`}>
              La source n'en connaît pas encore le détail. Écris-la à la main.
            </p>
          ) : hit.isSaga ? (
            <>
              <p className="text-[15px] font-semibold">Combien en as-tu {words.done.many} ?</p>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  aria-label="Un de moins"
                  disabled={done === 0}
                  onClick={() => setDone(done - 1)}
                  className={STEP_BUTTON}
                >
                  <Minus aria-hidden className="h-5 w-5" />
                </button>
                <p className="min-w-[110px] text-center" aria-live="polite">
                  <span className="block font-card text-[72px] font-extrabold leading-[0.9] text-primary-glow">
                    {done}
                  </span>
                  <span className="text-[13px] text-[#a3a3b3]">
                    sur {released.length} {released.length > 1 ? words.steps : words.step}
                  </span>
                </p>
                <button
                  type="button"
                  aria-label="Un de plus"
                  disabled={done >= released.length}
                  onClick={() => setDone(done + 1)}
                  className={STEP_BUTTON}
                >
                  <Plus aria-hidden className="h-5 w-5" />
                </button>
              </div>
              {released.length > 8 && (
                <input
                  type="range"
                  aria-label={`Combien de ${words.steps}`}
                  min={0}
                  max={released.length}
                  value={done}
                  onChange={(event) => setDone(Number(event.target.value))}
                  className="h-11 w-full accent-[var(--primary-glow)]"
                />
              )}
            </>
          ) : (
            <div className="w-full">
              <StatusSegmented kind={hit.kind} value={status} onChange={setStatus} />
            </div>
          )}

          {!known && !isLoading && path.length > 0 && (
            <button
              type="button"
              disabled={mark.isPending}
              onClick={add}
              className={cn(MAIN_BUTTON, "h-[52px] w-full text-[15.5px]")}
            >
              {mark.isPending ? (
                <Loader2 aria-label="Un instant" className="h-5 w-5 animate-spin" />
              ) : (
                "Ajouter à mes sagas"
              )}
            </button>
          )}
        </div>
      )}
    </DragSheet>
  );
}

function isSame(row: Book, hit: SagaHit): boolean {
  if (row.kind !== hit.kind) return false;
  if (hit.isSaga) {
    return row.series !== null && sagaId(row.kind, row.series) === sagaId(hit.kind, hit.title);
  }
  return row.external_id !== null && row.external_id === hit.steps[0]?.externalId;
}
