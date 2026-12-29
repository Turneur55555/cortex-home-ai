import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { BookCover } from "@/components/books/BookCover";
import { StarRating } from "@/components/books/StarRating";
import { StatusSegmented } from "@/components/books/StatusSegmented";
import { CARD_SURFACE, MAIN_BUTTON } from "@/components/shared/noteStyles";
import { useAuth } from "@/hooks/use-auth";
import {
  uploadBookCover,
  useCreateBook,
  useUpdateBook,
  type BookWithCover,
} from "@/hooks/useBooks";
import { KIND_WORDS } from "@/lib/books/kinds";
import { SAGA_KINDS, type Book, type BookStatus, type SagaKind } from "@/lib/books/types";
import { localDateYMD } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Draft = {
  kind: SagaKind;
  title: string;
  author: string;
  status: BookStatus;
  rating: number | null;
  started_on: string;
  finished_on: string;
  genre: string;
  pages: string;
  review: string;
  cover_url: string | null;
  cover_path: string | null;
  series: string;
  volume: string;
  published_year: string;
};

const str = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));
const num = (v: string): number | null => {
  const n = Number(v.replace(",", "."));
  return v.trim() && Number.isFinite(n) ? n : null;
};

const draftOf = (row: Partial<Book>): Draft => ({
  kind: row.kind ?? "book",
  title: row.title ?? "",
  author: row.author ?? "",
  status: row.status ?? "to_read",
  rating: row.rating ?? null,
  started_on: row.started_on ?? "",
  finished_on: row.finished_on ?? "",
  genre: row.genre ?? "",
  pages: str(row.pages),
  review: row.review ?? "",
  cover_url: row.cover_url ?? null,
  cover_path: row.cover_path ?? null,
  series: row.series ?? "",
  volume: str(row.volume),
  published_year: str(row.published_year),
});

const ROW = "relative flex min-h-[52px] items-center gap-3 px-4";
const LABEL = "w-24 shrink-0 text-[14px] text-[#c3c3cf]";
const INPUT =
  "min-w-0 flex-1 appearance-none bg-transparent text-right text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#8f8f9e]";

function TextRow({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  maxLength = 300,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputMode?: "numeric" | "decimal";
  maxLength?: number;
}) {
  return (
    <label className={ROW}>
      <span className={LABEL}>{label}</span>
      <input
        value={value}
        onChange={(event) =>
          onChange(inputMode ? event.target.value.replace(/[^\d.,]/g, "") : event.target.value)
        }
        maxLength={maxLength}
        inputMode={inputMode}
        placeholder={placeholder}
        className={INPUT}
      />
    </label>
  );
}

const longDay = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "long" });

/**
 * Une date lisible (« 21 mars 2026 ») : sur iPhone, un champ date vide s'affiche comme une case vide.
 * Le champ natif est posé par-dessus, invisible : le toucher ouvre le sélecteur du système.
 */
function DateRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={ROW}>
      <span className={LABEL}>{label}</span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-right text-base",
          value ? "font-semibold" : "text-[#8f8f9e]",
        )}
      >
        {value ? longDay(value) : "Choisir"}
      </span>
      <input
        type="date"
        aria-label={label}
        value={value}
        max={localDateYMD(new Date())}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
      {value && (
        <button
          type="button"
          aria-label={`Effacer : ${label}`}
          onClick={() => onChange("")}
          className="relative z-10 -mr-3 flex h-11 w-9 items-center justify-center text-[#c3c3cf]"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** La fiche d'une étape, à écrire ou à corriger. `onSaved` reçoit son identifiant. */
export function BookEditor({
  book,
  initialKind = "book",
  initialTitle = "",
  onSaved,
  onDelete,
}: {
  book?: BookWithCover;
  initialKind?: SagaKind;
  initialTitle?: string;
  onSaved: (id: string) => void;
  onDelete?: () => void;
}) {
  const { user } = useAuth();
  const create = useCreateBook();
  const update = useUpdateBook();
  const [draft, setDraft] = useState(() =>
    draftOf(book ?? { kind: initialKind, title: initialTitle, status: "read" }),
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const words = KIND_WORDS[draft.kind];

  const preview = useMemo(() => (coverFile ? URL.createObjectURL(coverFile) : null), [coverFile]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const set = <K extends keyof Draft>(key: K) => {
    return (value: Draft[K]) => setDraft((known) => ({ ...known, [key]: value }));
  };
  const coverSrc =
    preview ??
    (draft.cover_path && draft.cover_path === book?.cover_path ? book.coverSrc : draft.cover_url);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    let coverPath = draft.cover_path;
    if (coverFile) {
      try {
        coverPath = await uploadBookCover(user.id, coverFile);
      } catch {
        toast.error("La photo n'est pas partie. Réessaie avec du réseau.");
        setBusy(false);
        return;
      }
    }
    const input = {
      ...draft,
      isbn: book?.isbn,
      external_id: book?.external_id,
      saga_ref: book?.saga_ref,
      description: book?.description,
      started_on: draft.started_on || null,
      finished_on: draft.finished_on || null,
      cover_path: coverPath,
      pages: num(draft.pages),
      volume: num(draft.volume),
      published_year: num(draft.published_year),
    };
    try {
      if (book) {
        await update.mutateAsync({ id: book.id, input, previousCoverPath: book.cover_path });
        onSaved(book.id);
      } else {
        onSaved((await create.mutateAsync(input)).id);
      }
    } catch {
      // L'erreur est déjà affichée par l'écriture.
    } finally {
      setBusy(false);
    }
  };

  const card = `${CARD_SURFACE} divide-y divide-white/[0.07] overflow-hidden`;
  return (
    <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
      <div className="flex items-end gap-4">
        <div className="relative w-28 shrink-0">
          <BookCover src={coverSrc} title={draft.title || "Sans titre"} author={draft.author} />
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => setCoverFile(event.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            aria-label={coverSrc ? "Changer l'image" : "Ajouter une photo"}
            onClick={() => picker.current?.click()}
            className="absolute -bottom-2 -right-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary-glow text-[#191204] active:scale-95"
          >
            <Camera aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {(coverFile || draft.cover_path || draft.cover_url) && (
          <button
            type="button"
            onClick={() => {
              setCoverFile(null);
              setDraft((known) => ({ ...known, cover_path: null, cover_url: null }));
            }}
            className="ml-2 min-h-11 text-[13px] font-semibold text-[#c3c3cf]"
          >
            Retirer l'image
          </button>
        )}
      </div>

      <div role="group" aria-label="Catégorie" className="grid grid-cols-4 gap-1.5">
        {SAGA_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={draft.kind === kind}
            onClick={() => set("kind")(kind)}
            className={cn(
              "min-h-11 rounded-2xl text-[13.5px] font-bold",
              draft.kind === kind ? "bg-primary-glow text-[#191204]" : "bg-white/[0.07]",
            )}
          >
            {KIND_WORDS[kind].label}
          </button>
        ))}
      </div>

      <StatusSegmented kind={draft.kind} value={draft.status} onChange={set("status")} />
      {draft.status === "read" && <StarRating value={draft.rating} onChange={set("rating")} />}

      <div className={card}>
        <TextRow label="Titre" value={draft.title} onChange={set("title")} placeholder="Titre" />
        <TextRow label="Saga" value={draft.series} onChange={set("series")} placeholder="Aucune" />
        <TextRow
          label="Numéro"
          value={draft.volume}
          onChange={set("volume")}
          placeholder="Dans la saga"
          inputMode="decimal"
          maxLength={6}
        />
        <TextRow
          label={words.creator}
          value={draft.author}
          onChange={set("author")}
          placeholder="Facultatif"
        />
        <TextRow
          label="Genre"
          value={draft.genre}
          onChange={set("genre")}
          placeholder="Facultatif"
          maxLength={100}
        />
        {words.length && (
          <TextRow
            label={words.length.label}
            value={draft.pages}
            onChange={set("pages")}
            placeholder="Combien"
            inputMode="numeric"
            maxLength={5}
          />
        )}
        <TextRow
          label="Sortie"
          value={draft.published_year}
          onChange={set("published_year")}
          placeholder="Année"
          inputMode="numeric"
          maxLength={4}
        />
      </div>

      {draft.status !== "to_read" && (
        <div className={card}>
          <DateRow label="Commencé" value={draft.started_on} onChange={set("started_on")} />
          {draft.status === "read" && (
            <DateRow label="Fini" value={draft.finished_on} onChange={set("finished_on")} />
          )}
        </div>
      )}

      <label className={`${CARD_SURFACE} block p-4`}>
        <span className="text-[14px] text-[#c3c3cf]">Mon avis</span>
        <textarea
          value={draft.review}
          onChange={(event) => set("review")(event.target.value)}
          maxLength={5000}
          rows={4}
          placeholder="Ce que j'en retiens"
          className="mt-1.5 block w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-[#8f8f9e]"
        />
      </label>

      <button
        type="submit"
        disabled={busy || !draft.title.trim()}
        className={cn(MAIN_BUTTON, "h-[54px] w-full gap-2 text-[15.5px]")}
      >
        {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
        {book ? "Enregistrer" : "Ajouter à mes sagas"}
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="mx-auto flex min-h-11 items-center gap-2 px-3 text-[14px] font-semibold text-destructive"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          Supprimer
        </button>
      )}
    </form>
  );
}
