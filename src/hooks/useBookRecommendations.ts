import { useMutation } from "@tanstack/react-query";
import { callFunction } from "@/lib/callFunction";
import {
  buildTasteProfile,
  filterNewSuggestions,
  parseSuggestions,
} from "@/lib/books/recommendations";
import { searchSagas } from "@/hooks/useSagaSearch";
import { sagaKey } from "@/lib/books/series";
import type { Book, BookSuggestion } from "@/lib/books/types";

type EnrichedSuggestion = BookSuggestion & { coverUrl: string | null; pages: number | null };

/** Demande des idées de lecture à l'IA, retire les doublons, puis ajoute les couvertures. */
export function useBookRecommendations() {
  return useMutation({
    mutationFn: async ({
      books,
      wish,
    }: {
      books: readonly Book[];
      wish?: string;
    }): Promise<EnrichedSuggestion[]> => {
      const profile = buildTasteProfile(books);
      const answer = await callFunction("book-recommendations", {
        ...profile,
        wish: wish?.trim() || undefined,
      });
      const fresh = filterNewSuggestions(parseSuggestions(answer), books).slice(0, 8);
      return Promise.all(
        fresh.map(async (s) => {
          try {
            const hits = await searchSagas("book", s.title);
            const hit = hits.find(({ title }) => sagaKey(title) === sagaKey(s.title));
            const [step] = hit?.steps ?? [];
            return { ...s, coverUrl: hit?.coverUrl ?? null, pages: step?.length ?? null };
          } catch {
            return { ...s, coverUrl: null, pages: null };
          }
        }),
      );
    },
  });
}
