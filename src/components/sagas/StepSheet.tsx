import { Link } from "@tanstack/react-router";
import { BookCover } from "@/components/books/BookCover";
import { StarRating } from "@/components/books/StarRating";
import { StatusSegmented } from "@/components/books/StatusSegmented";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { KIND_WORDS, describeLength } from "@/lib/books/kinds";
import { describeRelease, type PathStep } from "@/lib/books/sagas";
import type { BookStatus, SagaKind } from "@/lib/books/types";
import { cn } from "@/lib/utils";

/** Une étape du chemin : où l'on en est, une note, et sa fiche. */
export function StepSheet({
  kind,
  step,
  coverSrc,
  missedBefore,
  busy,
  onStatus,
  onRate,
  onCatchUp,
  onClose,
}: {
  kind: SagaKind;
  step: PathStep | null;
  coverSrc: string | null;
  /** Les étapes d'avant qui ne sont pas cochées. */
  missedBefore: number;
  busy: boolean;
  onStatus: (status: BookStatus) => void;
  onRate: (rating: number | null) => void;
  onCatchUp: () => void;
  onClose: () => void;
}) {
  const words = KIND_WORDS[kind];
  const facts = step
    ? [
        step.row?.author ?? step.step?.author,
        describeLength(kind, step.length),
        step.released && describeRelease(step.released, step.state === "upcoming"),
      ].filter(Boolean)
    : [];
  return (
    <DragSheet
      open={step !== null}
      title={step?.name ?? ""}
      subtitle={facts.join(", ")}
      onClose={onClose}
    >
      {step && (
        <div className="flex flex-col gap-4 pb-2">
          <div className="mx-auto w-28">
            <BookCover src={coverSrc} title={step.name} />
          </div>
          {step.state === "upcoming" ? (
            <p className={`text-center ${SOFT_TEXT}`}>
              Pas encore sorti. Tu pourras le cocher le jour venu.
            </p>
          ) : (
            <>
              <StatusSegmented
                kind={kind}
                value={step.row?.status ?? null}
                onChange={(status) => !busy && onStatus(status)}
              />
              {step.row?.status === "read" && (
                <StarRating
                  value={step.row.rating}
                  onChange={(rating) => !busy && onRate(rating)}
                />
              )}
              {missedBefore > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCatchUp}
                  className={cn(step.row ? SOFT_BUTTON : MAIN_BUTTON, "w-full")}
                >
                  J'ai tout fini jusqu'ici ({words.theStep} {step.number} compris)
                </button>
              )}
            </>
          )}
          {step.row && (
            <Link
              to="/sagas/$id"
              params={{ id: step.row.id }}
              className={cn(SOFT_BUTTON, "w-full")}
            >
              Sa fiche, ton avis
            </Link>
          )}
        </div>
      )}
    </DragSheet>
  );
}
