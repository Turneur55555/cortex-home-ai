import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON } from "@/components/shared/noteStyles";
import {
  useCreateCollection,
  useDeleteCollection,
  useRenameCollection,
  type RecipeCollection,
} from "@/hooks/useCollections";
import { cn } from "@/lib/utils";

const INPUT =
  "h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#8f8f9e] focus:border-primary/60";
const ROUND =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.07] active:scale-95 disabled:opacity-50";
const MAX_NAME = 60;

/** Créer, renommer ou supprimer une collection. « Favoris » n'y est pas : c'est l'étoile de la page. */
export function CollectionsSheet({
  open,
  collections,
  onClose,
}: {
  open: boolean;
  collections: readonly RecipeCollection[];
  onClose: () => void;
}) {
  const create = useCreateCollection();
  const rename = useRenameCollection();
  const remove = useDeleteCollection();
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<RecipeCollection | null>(null);

  const submitNew = (event: FormEvent) => {
    event.preventDefault();
    if (newName.trim()) create.mutate(newName, { onSuccess: () => setNewName("") });
  };
  const submitName = (event: FormEvent) => {
    event.preventDefault();
    if (renaming?.name.trim()) rename.mutate(renaming, { onSuccess: () => setRenaming(null) });
  };

  return (
    <>
      <DragSheet open={open} title="Mes collections" onClose={onClose}>
        <form onSubmit={submitNew} className="flex gap-2">
          <input
            aria-label="Nouvelle collection"
            placeholder="Nouvelle collection"
            maxLength={MAX_NAME}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className={INPUT}
          />
          <button
            type="submit"
            aria-label="Créer la collection"
            disabled={create.isPending || !newName.trim()}
            className={cn(MAIN_BUTTON, "h-12 w-12 px-0")}
          >
            <Plus aria-hidden className="h-5 w-5" />
          </button>
        </form>
        <ul className="mt-3 divide-y divide-white/[0.07]">
          {collections.map((collection) => {
            const { id, name } = collection;
            return (
              <li key={id} className="flex min-h-[60px] items-center gap-2 py-1.5">
                {renaming?.id === id ? (
                  <form onSubmit={submitName} className="flex flex-1 gap-2">
                    <input
                      autoFocus
                      aria-label={`Nouveau nom de ${name}`}
                      maxLength={MAX_NAME}
                      value={renaming.name}
                      onChange={(event) => setRenaming({ id, name: event.target.value })}
                      className={INPUT}
                    />
                    <button
                      type="submit"
                      aria-label="Valider le nom"
                      disabled={rename.isPending || !renaming.name.trim()}
                      className={cn(MAIN_BUTTON, "h-12 w-12 px-0")}
                    >
                      <Check aria-hidden className="h-5 w-5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 text-[15px] font-semibold">{name}</span>
                    <button
                      type="button"
                      aria-label={`Renommer ${name}`}
                      onClick={() => setRenaming({ id, name })}
                      className={ROUND}
                    >
                      <Pencil aria-hidden className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${name}`}
                      onClick={() => setRemoving(collection)}
                      className={cn(ROUND, "text-destructive")}
                    >
                      <Trash2 aria-hidden className="h-4 w-4" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </DragSheet>
      {removing && (
        <ConfirmDialog
          title={`Supprimer « ${removing.name} » ?`}
          message="Les recettes qu'elle contient restent dans ton carnet."
          confirmLabel="Supprimer"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
