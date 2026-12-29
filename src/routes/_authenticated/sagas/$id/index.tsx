import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { BookBackdrop, BookCover } from "@/components/books/BookCover";
import { StarRating } from "@/components/books/StarRating";
import { HEADER_ICON, SAGA_PAGE, SagaHeader } from "@/components/sagas/SagaHeader";
import { PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBook } from "@/hooks/useBooks";
import { KIND_WORDS, describeLength, formatNumber } from "@/lib/books/kinds";
import { sagaId } from "@/lib/books/sagas";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/sagas/$id/")({
  head: () => ({ meta: [{ title: "Fiche — ICORTEX" }] }),
  component: StepPage,
});

const longDay = (day: string | null) =>
  day && new Date(`${day}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "long" });

/** La fiche d'un tome, d'une saison, d'un film ou d'un jeu : la note, l'avis, le résumé. */
function StepPage() {
  const { id } = Route.useParams();
  const { data: row, isLoading } = useBook(id);
  const [wholeSummary, setWholeSummary] = useState(false);
  const saga = row?.series ? sagaId(row.kind, row.series) : undefined;
  const back = { to: "/sagas", search: saga ? { saga } : {} } as const;

  if (!row) {
    return (
      <main className={SAGA_PAGE}>
        <SagaHeader title={isLoading ? "" : "Introuvable"} back={back} />
        {isLoading ? (
          <Skeleton className="mt-6 h-[420px] w-full rounded-3xl" aria-busy="true" />
        ) : (
          <p className={`mt-6 ${SOFT_TEXT}`}>Cette fiche n'existe plus.</p>
        )}
      </main>
    );
  }

  const words = KIND_WORDS[row.kind];
  const facts = [
    row.author,
    describeLength(row.kind, row.pages),
    row.published_year && String(row.published_year),
    row.genre,
  ].filter(Boolean);
  const dates = [
    row.started_on && `Commencé le ${longDay(row.started_on)}`,
    row.status === "read" && row.finished_on && `Fini le ${longDay(row.finished_on)}`,
  ].filter(Boolean);

  return (
    <main className={cn(SAGA_PAGE, "relative isolate")}>
      <BookBackdrop src={row.coverSrc} />
      <SagaHeader title={words.label} back={back}>
        <Link
          to="/sagas/$id/modifier"
          params={{ id: row.id }}
          aria-label="Modifier"
          className={HEADER_ICON}
        >
          <Pencil aria-hidden className="h-[18px] w-[18px]" />
        </Link>
      </SagaHeader>

      <div className="mt-5 flex flex-col items-center text-center">
        <div className="w-40">
          <BookCover src={row.coverSrc} title={row.title} author={row.author} />
        </div>
        <h2 className="mt-5 text-balance font-card text-[38px] font-extrabold leading-[0.98]">
          {row.title}
        </h2>
        {facts.length > 0 && <p className="mt-2 text-[14px] text-[#c3c3cf]">{facts.join(", ")}</p>}
        <p className="mt-3 rounded-full bg-primary-glow px-4 py-1.5 text-[13.5px] font-bold text-[#191204]">
          {words.status[row.status]}
        </p>
        {row.status === "read" && row.rating !== null && (
          <div className="mt-3">
            <StarRating value={row.rating} />
          </div>
        )}
        {dates.map((date) => (
          <p key={String(date)} className="mt-1 text-[13px] text-[#a3a3b3]">
            {date}
          </p>
        ))}
      </div>

      {row.review && (
        <section className={`${PLAIN_CARD} mt-6`}>
          <h3 className="text-[14.5px] font-bold">Mon avis</h3>
          <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed">{row.review}</p>
        </section>
      )}
      {row.description && (
        <section className={`${PLAIN_CARD} mt-3.5`}>
          <h3 className="text-[14.5px] font-bold">Résumé</h3>
          <p
            className={cn(
              "mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-[#c3c3cf]",
              !wholeSummary && "line-clamp-5",
            )}
          >
            {row.description}
          </p>
          {row.description.length > 260 && (
            <button
              type="button"
              onClick={() => setWholeSummary(!wholeSummary)}
              className="-mb-2 min-h-11 text-[13px] font-bold text-primary-bright"
            >
              {wholeSummary ? "Réduire" : "Lire la suite"}
            </button>
          )}
        </section>
      )}

      {saga && (
        <Link {...back} className={cn(SOFT_BUTTON, "mt-5 w-full")}>
          {row.series}
          {row.volume !== null && `, ${words.step} ${formatNumber(row.volume)}`} : voir la saga
        </Link>
      )}
    </main>
  );
}
