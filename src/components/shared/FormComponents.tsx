import { useEffect } from "react";
import { ChevronLeft, Loader2, X } from "lucide-react";
import { Portal } from "@/components/Portal";
import { MAIN_BUTTON } from "@/components/shared/noteStyles";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

/** Feuille du bas d'un formulaire : le dessin de `DragSheet`, sans le glisser. */
export function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/65"
        // Remonte la feuille au-dessus du clavier iPhone (voir keyboardInset.ts).
        style={{ paddingBottom: "var(--keyboard-inset, 0px)" }}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="max-h-[calc(92dvh_-_var(--keyboard-inset,0px))] w-full max-w-[430px] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/[0.12] bg-[#121118] p-5 shadow-elevated"
          style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 className="pt-1 font-card text-[34px] font-extrabold leading-[34px]">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </Portal>
  );
}

/**
 * Sheet plein écran :
 * - overlay full-viewport
 * - header sticky avec bouton retour + titre
 * - corps scrollable, même design system
 * - animation d'entrée slide-up + bloc du scroll body
 */
export function FullscreenSheet({
  title,
  subtitle,
  onClose,
  backLabel = "Nutrition",
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  useBodyScrollLock();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex flex-col bg-background animate-in slide-in-from-bottom duration-200"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header
          className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-background/95 px-5 backdrop-blur-md"
          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))", paddingBottom: "0.75rem" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:text-foreground"
            aria-label={`Retour ${backLabel}`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              {backLabel}
            </p>
            <h1 className="truncate text-base font-bold tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
          {actions}
        </header>
        <div
          className="flex-1 overflow-y-auto px-5 pt-5"
          style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}
        >
          {children}
        </div>
      </div>
    </Portal>
  );
}

export function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  step,
  max,
  inputMode,
  placeholder,
  required,
  textarea,
  rows = 2,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  step?: string;
  max?: string;
  inputMode?: "decimal" | "numeric";
  placeholder?: string;
  required?: boolean;
  textarea?: boolean;
  rows?: number;
}) {
  // font-size >= 16px prevents iOS auto-zoom on focus
  const cls =
    "w-full min-w-0 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#8f8f9e] focus:border-primary/60";
  const isNumeric = type === "number" || step != null;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] leading-snug text-[#c3c3cf]">
        {label}
      </label>
      {textarea ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          autoComplete="off"
          className={`${cls} py-3`}
        />
      ) : (
        <input
          id={id}
          type={type}
          step={step}
          max={max}
          inputMode={inputMode ?? (isNumeric ? "decimal" : undefined)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoComplete="off"
          className={`${cls} h-12`}
        />
      )}
    </div>
  );
}

export function SubmitButton({
  pending,
  disabled = false,
  children,
}: {
  pending: boolean;
  /** Il manque de quoi enregistrer. */
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={`${MAIN_BUTTON} h-12 w-full gap-2`}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormGroup({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-3.5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h4 className="text-[14.5px] font-bold">{title}</h4>
        {subtitle && <span className="text-[12.5px] text-[#a3a3b3]">{subtitle}</span>}
      </div>
      {children}
    </div>
  );
}
