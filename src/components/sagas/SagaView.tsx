import { useState } from "react";
import { BookOpen, Check, Clapperboard, Gamepad2, Loader2, Trash2, Tv } from "lucide-react";
import { SagaPath } from "@/components/sagas/SagaPath";
import { StepSheet } from "@/components/sagas/StepSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useDeleteBooks, useMarkSteps, type BookWithCover } from "@/hooks/useBooks";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useSagaSteps } from "@/hooks/useSagaSearch";
import { KIND_WORDS, formatNumber } from "@/lib/books/kinds";
import {
  describePath,
  rowOfStep,
  sagaPath,
  statusPatch,
  type PathStep,
  type Saga,
} from "@/lib/books/sagas";
import type { BookStatus, SagaKind } from "@/lib/books/types";
import { cn } from "@/lib/utils";

export const KIND_ICON = { book: BookOpen, show: Tv, movie: Clapperboard, game: Gamepad2 } as const;

const titleSize = (title: string) =>
  title.length <= 16 ? "text-[52px]" : title.length <= 30 ? "text-[42px]" : "text-[32px]";

/** « Commencer le tome 2 », « J'ai fini la saison 3 », « J'ai vu Thor ». */
function nextAction(kind: SagaKind, step: PathStep): { label: string; status: BookStatus } {
  const words = KIND_WORDS[kind];
  const isNumbered = kind === "book" || kind === "show";
  const what = isNumbered ? `${words.theStep} ${formatNumber(step.number)}` : step.name;
  if (kind === "movie") return { label: `J'ai vu ${what}`, status: "read" };
  return step.state === "current"
    ? { label: `J'ai fini ${what}`, status: "read" }
    : { label: `Commencer ${what}`, status: "reading" };
}

/** Une saga en entier : son nom, où tu en es, le chemin, et le bouton de la suite. */
export function SagaView({ saga }: { saga: Saga<BookWithCover> }) {
  const today = useLocalToday();
  const online = useSagaSteps(saga.key, saga);
  const mark = useMarkSteps();
  const remove = useDeleteBooks();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const path = sagaPath(saga, online.data ?? [], today);
  const open = path.find(({ key }) => key === openKey) ?? null;
  const next = path.find(({ state }) => state === "current" || state === "next");
  const action = next && nextAction(saga.kind, next);
  const Icon = action?.status === "read" ? Check : KIND_ICON[saga.kind];
  const before = open
    ? path.slice(0, path.indexOf(open) + 1).filter(({ state }) => state !== "done")
    : [];

  const setStatus = (
    steps: readonly PathStep<BookWithCover>[],
    status: BookStatus,
    date?: string,
  ) =>
    mark.mutate({
      updates: steps.flatMap(({ row }) =>
        row ? [{ id: row.id, patch: statusPatch(row, status, date) }] : [],
      ),
      creates: steps
        .filter(({ row }) => !row)
        .map((step) => ({ ...rowOfStep(saga, step, status), ...statusPatch(null, status, date) })),
    });

  return (
    <section aria-label={saga.title}>
      <h2
        className={cn(
          "mt-5 text-balance break-words font-card font-extrabold",
          titleSize(saga.title),
          "leading-[0.95]",
        )}
      >
        {saga.title}
      </h2>
      <p className="mt-1.5 text-[14px] leading-snug text-[#c3c3cf]">
        {describePath(saga.kind, path)}
      </p>

      <SagaPath
        // Le chemin se cadre à l'ouverture : il se recadre quand la suite arrive de la source.
        key={path.length}
        kind={saga.kind}
        path={path}
        onStep={({ key }) => setOpenKey(key)}
      />

      {online.isFetching && !online.data?.length && (
        <p className={`mt-3 flex items-center gap-2 ${SOFT_TEXT}`}>
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          Je cherche la suite de la saga.
        </p>
      )}

      {next && action && (
        <button
          type="button"
          disabled={mark.isPending}
          onClick={() => setStatus([next], action.status, today)}
          className={cn(MAIN_BUTTON, "mt-5 min-h-[60px] w-full gap-2.5 text-[17px]")}
        >
          <Icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.4} />
          <span className="line-clamp-2">{action.label}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-3 text-[13px] font-semibold text-[#a3a3b3]"
      >
        <Trash2 aria-hidden className="h-4 w-4" />
        Retirer cette saga
      </button>

      <StepSheet
        kind={saga.kind}
        step={open}
        coverSrc={
          saga.rows.find(({ id }) => id === open?.row?.id)?.coverSrc ?? open?.coverUrl ?? null
        }
        missedBefore={before.length - 1}
        busy={mark.isPending}
        onStatus={(status) => open && setStatus([open], status, today)}
        onRate={(rating) =>
          open?.row &&
          mark.mutate({
            updates: [{ id: open.row.id, patch: { status: open.row.status, rating } }],
            creates: [],
          })
        }
        onCatchUp={() => {
          setStatus(before, "read");
          setOpenKey(null);
        }}
        onClose={() => setOpenKey(null)}
      />
      {confirming && (
        <ConfirmDialog
          title={`Retirer ${saga.title} ?`}
          message="Ce que tu as coché, tes notes et tes avis sur cette saga seront effacés."
          confirmLabel="Retirer"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(saga.rows, { onSuccess: () => setConfirming(false) })}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
