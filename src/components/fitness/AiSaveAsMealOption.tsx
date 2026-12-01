import { BookmarkPlus } from "lucide-react";

/**
 * « Enregistrer aussi dans Mes repas » sous la révision d'une analyse IA
 * (photo, voix) : un plat qu'on refait (ramen, salade thaï…) se rajoute
 * ensuite en un appui depuis « Mes repas », sans nouvelle photo.
 */

interface AiSaveAsMealOptionProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  name: string;
  onNameChange: (name: string) => void;
  disabled?: boolean;
}

export function AiSaveAsMealOption({
  checked,
  onCheckedChange,
  name,
  onNameChange,
  disabled,
}: AiSaveAsMealOptionProps) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onCheckedChange(e.target.checked)}
          className="h-5 w-5 shrink-0 accent-[var(--primary)]"
        />
        <BookmarkPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="text-sm font-semibold">Enregistrer aussi dans Mes repas</span>
      </label>
      {checked && (
        <input
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          disabled={disabled}
          maxLength={80}
          autoComplete="off"
          aria-label="Nom du repas enregistré"
          className="mt-2 w-full rounded-lg border border-border bg-card px-2.5 py-2 text-base outline-none focus:border-primary"
        />
      )}
    </div>
  );
}
