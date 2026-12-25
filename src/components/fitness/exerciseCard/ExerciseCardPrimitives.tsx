// ============================================================
// Primitives visuelles partagées par les cartes d'exercice du module
// Séance — ActiveExerciseCard (séance active, avec performances/historique)
// et TemplateExerciseCard (modèle de séance sauvegardé, sans performances).
// Objectif : une seule source de vérité pour l'apparence (carte, en-tête,
// photo, champ chiffré, boutons) afin que les deux écrans restent
// visuellement indiscernables sans dupliquer le markup.
// ============================================================

import { useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  Dumbbell,
  Loader2,
  Minus,
  Plus,
  type LucideIcon,
} from "lucide-react";

// ─── Carte ───────────────────────────────────────────────────────────────────
//
// Carte de séance V2 (2026-07-29) — nettement plus compacte (~30-40% de
// hauteur en moins) : padding réduit, coins toujours arrondis mais moins
// larges, mêmes codes visuels (bordure, ombre douce, animation d'entrée).

export function ExerciseCardContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-white/5 bg-surface/80 p-2 shadow-[0_4px_24px_-12px_rgba(0,0,0,0.5)] animate-in fade-in slide-in-from-bottom-2 duration-300">
      {children}
    </div>
  );
}

// ─── Photo + upload ──────────────────────────────────────────────────────────
//
// Priorité d'affichage du média (2e itération carte de séance) : photo du
// dataset > GIF du dataset (anime nativement via <img>) > photo utilisateur
// > icône haltère générique — l'icône ne doit plus apparaître que pour les
// rares exercices sans média d'aucune sorte.

export function ExercisePhotoTile({
  imageUrl,
  datasetPhotoUrl,
  datasetGifUrl,
  name,
  onOpenPreview,
  onPickPhoto,
  uploading,
}: {
  /** Photo utilisateur (repli si aucun média dataset). */
  imageUrl: string | null;
  /** Photo du dataset — priorité 1. Absent pour les exercices non enrichis. */
  datasetPhotoUrl?: string | null;
  /** GIF du dataset — priorité 2 (avant la photo utilisateur). */
  datasetGifUrl?: string | null;
  name: string;
  onOpenPreview?: () => void;
  onPickPhoto: (file: File) => void;
  uploading: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const displayUrl = datasetPhotoUrl ?? datasetGifUrl ?? imageUrl;
  return (
    <div className="relative h-[104px] w-[104px] shrink-0">
      <button
        type="button"
        onClick={onOpenPreview}
        aria-label="Voir la photo et les détails"
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-black/25 ring-1 ring-white/10 transition-opacity active:opacity-70"
      >
        {displayUrl ? (
          <img src={displayUrl} alt={name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <Dumbbell className="h-7 w-7 text-primary/70" />
        )}
      </button>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        aria-label="Ajouter une photo"
        className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-card border border-border shadow-sm text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
      >
        {uploading ? (
          <Loader2 className="h-2.5 w-2.5 animate-spin" />
        ) : (
          <Camera className="h-2.5 w-2.5" />
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPickPhoto(file);
        }}
      />
    </div>
  );
}

// ─── En-tête (photo + titre repliable + badges + actions) ──────────────────

export function ExerciseCardHeader({
  photo,
  title,
  collapsed,
  onToggleCollapse,
  metaLine,
  badges,
  actions,
}: {
  photo: React.ReactNode;
  title: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  metaLine?: React.ReactNode;
  badges?: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {photo}

      <button type="button" onClick={onToggleCollapse} className="min-w-0 flex-1 text-left">
        <div className="flex items-start gap-1.5">
          <h3 className="line-clamp-1 flex-1 text-[14px] font-semibold leading-tight tracking-tight">
            {title}
          </h3>
          <ChevronDown
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-transform duration-200 ${
              collapsed ? "" : "rotate-180"
            }`}
          />
        </div>

        {metaLine}

        {badges && <div className="mt-1 flex flex-wrap items-center gap-1">{badges}</div>}
      </button>

      <div className="flex shrink-0 flex-col gap-1">{actions}</div>
    </div>
  );
}

// ─── Boutons ─────────────────────────────────────────────────────────────────

export function ExerciseCardIconButton({
  icon: Icon,
  onClick,
  label,
  disabled,
  variant = "default",
}: {
  icon: LucideIcon;
  onClick: () => void;
  label: string;
  disabled?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-muted-foreground transition-all active:scale-90 disabled:opacity-30 ${
        variant === "destructive"
          ? "hover:bg-destructive/10 hover:text-destructive"
          : "hover:bg-primary/10 hover:text-primary"
      }`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

export function ExerciseCardPillButton({
  icon: Icon = Plus,
  label,
  onClick,
  disabled,
}: {
  icon?: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-white/[0.05] text-[13px] font-semibold text-primary transition-all active:scale-[0.99] hover:bg-primary/10 disabled:opacity-50"
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

/** CTA "Ajouter un exercice" — même bouton en séance active et en modèle. */
export function AddExerciseButton({
  onClick,
  disabled,
  label = "Ajouter un exercice",
}: {
  onClick: () => void;
  disabled?: boolean;
  /** Additif (musculation hybride, 2026-08-04) : libellé personnalisable
   *  pour les appelants qui ajoutent autre chose qu'un "exercice" (ex. un
   *  bloc course/HYROX à l'intérieur d'une séance Musculation). Défaut
   *  inchangé pour tout appelant existant. */
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] py-4 text-sm font-semibold text-primary transition-all active:scale-[0.99] hover:border-primary/40 hover:bg-primary/5 disabled:opacity-50"
    >
      {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      {label}
    </button>
  );
}

// ─── Confirmation de suppression (exercice) ─────────────────────────────────

export function ExerciseCardConfirmDelete({
  label,
  detail,
  onCancel,
  onConfirm,
}: {
  label: string;
  detail?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="mt-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 animate-in fade-in zoom-in-95 duration-150">
      <p className="text-sm font-semibold text-destructive">{label}</p>
      {detail && <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-border py-2 text-xs font-medium"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 rounded-xl bg-destructive py-2 text-xs font-semibold text-destructive-foreground"
        >
          Supprimer
        </button>
      </div>
    </div>
  );
}

// ─── Ligne de série ou de répétition ─────────────────────────────────────────

/** Pastille de tendance par rapport à la dernière séance, dans `ExerciseCardSetIndex`. */
export function ExerciseCardTrend({ trend }: { trend: "up" | "down" | "equal" | null }) {
  if (!trend) return null;
  return (
    <span className="absolute -right-1 -top-1 rounded-full bg-background p-px">
      {trend === "up" ? (
        <ArrowUp className="h-3 w-3 text-success" aria-label="Progression" />
      ) : trend === "down" ? (
        <ArrowDown className="h-3 w-3 text-destructive" aria-label="Régression" />
      ) : (
        <Minus className="h-3 w-3 text-muted-foreground/50" aria-label="Identique" />
      )}
    </span>
  );
}

export function ExerciseCardDoneButton({
  done,
  label,
  onToggle,
}: {
  done: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-90 ${
        done
          ? "bg-success text-success-foreground shadow-[0_0_0_4px_rgba(34,197,94,0.12)]"
          : "bg-white/[0.06] text-muted-foreground/40 hover:text-muted-foreground"
      }`}
    >
      <Check
        className={`h-5 w-5 transition-transform duration-200 ${done ? "scale-100" : "scale-90"}`}
        strokeWidth={done ? 3 : 2.5}
      />
    </button>
  );
}

/** Remplace la ligne le temps de confirmer sa suppression. */
export function ExerciseCardRowDelete({
  question,
  onCancel,
  onConfirm,
}: {
  question: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-2xl bg-destructive/10 px-4 py-3 animate-in fade-in zoom-in-95 duration-150">
      <span className="text-xs font-medium text-muted-foreground">{question}</span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground"
        >
          Non
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-lg bg-destructive/20 px-2.5 py-1 text-xs font-bold text-destructive"
        >
          Oui
        </button>
      </div>
    </li>
  );
}

// ─── Champ chiffré tactile (kg / reps) ──────────────────────────────────────

export function ExerciseCardStatField({
  value,
  onChange,
  onCommit,
  placeholder,
  unit,
  step,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  onCommit: (v: string) => void;
  placeholder: string;
  unit: string;
  step?: string;
  /** CHANTIER 9 (F1) — nom accessible explicite. Sans lui, le seul texte du
   *  label est l'unité (« kg », « reps ») : un lecteur d'écran annonce donc
   *  « kg » à l'identique sur chaque série, sans jamais dire laquelle. */
  ariaLabel?: string;
}) {
  return (
    <label className="flex h-12 flex-1 flex-col items-center justify-center rounded-[14px] bg-white/[0.05] transition-all focus-within:bg-primary/10 focus-within:ring-1 focus-within:ring-primary/40">
      <input
        type="number"
        inputMode="decimal"
        // Une valeur négative n'a aucun sens ici (répétitions, charge, allure,
        // distance) : `min` le dit au navigateur, et la validation métier la
        // refuse de toute façon (cf. lib/fitness/sets.ts, chantier 9 C1).
        min="0"
        step={step}
        value={value}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onCommit(e.target.value)}
        className="w-full bg-transparent text-center text-[15px] font-bold leading-none tabular-nums outline-none placeholder:font-semibold placeholder:text-muted-foreground/25"
      />
      <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/45">
        {unit}
      </span>
    </label>
  );
}

/** Capsule numérotée à gauche d'une ligne de série — même taille que le
 *  champ chiffré pour rester alignée dans la ligne. */
export function ExerciseCardSetIndex({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex h-12 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/[0.06]">
      {children}
    </div>
  );
}

/** Ligne de série générique (capsule + zone de contenu + actions) — le
 *  contenu de la capsule et les actions restent fournis par l'appelant
 *  (séance active : 1RM live/tendance/validation ; modèle : rien). */
export function ExerciseCardSetRow({
  tone,
  children,
}: {
  tone?: "success" | "warning" | null;
  children: React.ReactNode;
}) {
  return (
    <li
      className={`group flex items-center gap-1.5 rounded-2xl py-1 pl-1 pr-1 transition-colors ${
        tone === "success" ? "bg-success/[0.07]" : tone === "warning" ? "bg-warning/[0.06]" : ""
      }`}
    >
      {children}
    </li>
  );
}
