import { useState } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { BookCover } from "@/components/books/BookCover";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useBookRecommendations } from "@/hooks/useBookRecommendations";
import { useCreateBook, type BookWithCover } from "@/hooks/useBooks";
import { cn } from "@/lib/utils";

/** Des idées de lecture, d'après les livres lus et leurs notes. Un toucher les ajoute à lire. */
export function RecommendationsPanel({ books }: { books: readonly BookWithCover[] }) {
  const reco = useBookRecommendations();
  const create = useCreateBook();
  const [wish, setWish] = useState("");
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  return (
    <section className="mt-8">
      <h2 className="text-[19px] font-extrabold tracking-tight">Pas d'idée ?</h2>
      <p className={`mt-0.5 ${SOFT_TEXT}`}>L'app t'en propose d'après ce que tu as aimé.</p>
      <div className="mt-3 flex gap-2">
        <input
          aria-label="Une envie"
          value={wish}
          onChange={(event) => setWish(event.target.value)}
          maxLength={300}
          placeholder="Polar, court, drôle…"
          className="h-12 min-w-0 flex-1 rounded-2xl bg-white/[0.09] px-3.5 text-base outline-none placeholder:text-[#a3a3b3]"
        />
        <button
          type="button"
          disabled={reco.isPending}
          onClick={() => {
            setAdded(new Set());
            reco.mutate(
              { books, wish },
              { onError: (e) => toast.error(e instanceof Error ? e.message : "Erreur") },
            );
          }}
          className={cn(MAIN_BUTTON, "h-12 gap-2")}
        >
          {reco.isPending ? (
            <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles aria-hidden className="h-4 w-4" />
          )}
          Proposer
        </button>
      </div>

      {reco.data?.length === 0 && <p className={`mt-4 ${SOFT_TEXT}`}>Rien de nouveau. Réessaie.</p>}
      <ul className="mt-3">
        {reco.data?.map((idea) => {
          const key = `${idea.title}|${idea.author}`;
          const isAdded = added.has(key);
          return (
            <li key={key} className="flex gap-3.5 border-t border-white/[0.07] py-4">
              <span className="w-16 shrink-0">
                <BookCover src={idea.coverUrl} title={idea.title} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold leading-tight">{idea.title}</p>
                <p className="text-[13px] text-[#a3a3b3]">{idea.author}</p>
                <p className={`mt-1 ${SOFT_TEXT}`}>{idea.why}</p>
                <button
                  type="button"
                  disabled={isAdded || create.isPending}
                  onClick={() =>
                    create.mutate(
                      {
                        kind: "book",
                        title: idea.title,
                        author: idea.author,
                        status: "to_read",
                        pages: idea.pages,
                        cover_url: idea.coverUrl,
                      },
                      { onSuccess: () => setAdded((known) => new Set(known).add(key)) },
                    )
                  }
                  className={cn(SOFT_BUTTON, "mt-2 gap-1.5")}
                >
                  <Plus aria-hidden className="h-4 w-4" />
                  {isAdded ? "Dans ta liste" : "À lire"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
