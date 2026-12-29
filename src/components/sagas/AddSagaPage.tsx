import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Loader2, PenLine, Search, X } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { BookEditor } from "@/components/books/BookEditor";
import { RecommendationsPanel } from "@/components/books/RecommendationsPanel";
import { AddSagaSheet } from "@/components/sagas/AddSagaSheet";
import { SAGA_PAGE, SagaHeader } from "@/components/sagas/SagaHeader";
import { KIND_ICON } from "@/components/sagas/SagaView";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBooks } from "@/hooks/useBooks";
import { useSagaSearch } from "@/hooks/useSagaSearch";
import { KIND_WORDS, describeLength } from "@/lib/books/kinds";
import { sagaId } from "@/lib/books/sagas";
import { SAGA_KINDS, type SagaHit, type SagaKind } from "@/lib/books/types";
import { cn } from "@/lib/utils";

function describeHit({ kind, isSaga, steps, author }: SagaHit): string {
  const words = KIND_WORDS[kind];
  const [step] = steps;
  const size = !isSaga
    ? describeLength(kind, step?.length ?? null)
    : steps.length > 1
      ? `${steps.length} ${words.steps}`
      : "Saga";
  const year = isSaga ? null : step?.released?.slice(0, 4);
  return [kind === "show" ? "Série" : size, year, author].filter(Boolean).join(", ");
}

/** Chercher une saga, la toucher, dire où l'on en est. */
export function AddSagaPage() {
  const navigate = useNavigate();
  const { data: rows } = useBooks();
  const [kind, setKind] = useState<SagaKind>("book");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<SagaHit | null>(null);
  const [byHand, setByHand] = useState(false);
  const search = useSagaSearch(kind, query);
  const hits = query.trim().length >= 2 ? (search.data ?? []) : [];

  if (byHand) {
    return (
      <main className={SAGA_PAGE}>
        <SagaHeader title="À la main" back={{ to: "/sagas" }} />
        <BookEditor
          initialKind={kind}
          initialTitle={query.trim()}
          onSaved={(id) => void navigate({ to: "/sagas/$id", params: { id }, replace: true })}
        />
      </main>
    );
  }

  return (
    <main className={SAGA_PAGE}>
      <SagaHeader title="Ajouter" back={{ to: "/sagas" }} />

      <div role="group" aria-label="Catégorie" className="mt-4 grid grid-cols-4 gap-1.5">
        {SAGA_KINDS.map((option) => {
          const Icon = KIND_ICON[option];
          return (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(option)}
              className={cn(
                "flex h-[66px] flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-bold",
                kind === option
                  ? "bg-primary-glow text-[#191204]"
                  : "bg-white/[0.07] text-[#c3c3cf]",
              )}
            >
              <Icon aria-hidden className="h-5 w-5" />
              {KIND_WORDS[option].label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex h-[52px] items-center gap-2.5 rounded-2xl bg-white/[0.09] pl-3.5 pr-1">
        <Search aria-hidden className="h-[18px] w-[18px] shrink-0 text-[#a3a3b3]" />
        <input
          type="search"
          aria-label="Rechercher"
          enterKeyHint="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={KIND_WORDS[kind].search}
          className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-[#a3a3b3] [&::-webkit-search-cancel-button]:hidden"
        />
        {search.isSearching ? (
          <Loader2 aria-label="Recherche" className="mr-3 h-5 w-5 animate-spin text-[#a3a3b3]" />
        ) : (
          query && (
            <button
              type="button"
              aria-label="Effacer"
              onClick={() => setQuery("")}
              className="flex h-11 w-11 items-center justify-center"
            >
              <X aria-hidden className="h-[18px] w-[18px] text-[#c3c3cf]" />
            </button>
          )
        )}
      </div>

      {search.isError && !search.isSearching && (
        <p className={`mt-5 ${SOFT_TEXT}`}>
          La recherche ne répond pas. Avec du réseau, réessaie ; sinon, écris-la à la main.
        </p>
      )}
      {search.isSuccess && hits.length === 0 && !search.isSearching && (
        <p className={`mt-5 ${SOFT_TEXT}`}>
          Rien ne porte ce nom.
          {kind === "show" &&
            " Essaie son titre d'origine : « Game of Thrones » plutôt que « Le Trône de fer »."}
        </p>
      )}

      {hits.length === 0 && search.isSearching && (
        <Skeleton className="mt-4 h-[320px] w-full rounded-3xl" aria-busy="true" />
      )}
      {hits.length > 0 && (
        <ul className="mt-3">
          {hits.map((hit) => (
            <li
              key={`${hit.ref ?? hit.steps[0]?.externalId}`}
              className="border-b border-white/[0.07] last:border-0"
            >
              <button
                type="button"
                onClick={() => setPicked(hit)}
                className="flex w-full items-center gap-3.5 py-2.5 text-left active:opacity-70"
              >
                <span className="w-[52px] shrink-0">
                  <BookCover src={hit.coverUrl} title={hit.title} rounded="rounded-[5px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15.5px] font-bold leading-tight">
                    {hit.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-[#a3a3b3]">
                    {describeHit(hit)}
                  </span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a3a3b3]" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setByHand(true)}
        className={cn(SOFT_BUTTON, "mt-5 w-full gap-2")}
      >
        <PenLine aria-hidden className="h-4 w-4" />
        L'écrire à la main
      </button>

      {kind === "book" && query === "" && (
        <RecommendationsPanel books={(rows ?? []).filter((row) => row.kind === "book")} />
      )}

      <AddSagaSheet
        key={picked ? `${picked.kind}:${picked.ref}:${picked.title}` : "none"}
        hit={picked}
        rows={rows ?? []}
        onClose={() => setPicked(null)}
        onAdded={({ kind: added, title, isSaga }) =>
          void navigate({
            to: "/sagas",
            search: isSaga ? { saga: sagaId(added, title) } : {},
            replace: true,
          })
        }
      />
    </main>
  );
}
