import { useEffect, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Portal } from "@/components/Portal";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { cn } from "@/lib/utils";

const ICON_BUTTON =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.11] active:scale-95 disabled:opacity-50";

export function HeaderButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={ICON_BUTTON}
    >
      {children}
    </button>
  );
}

/** Un écran entier posé sur la page : retour, titre, deux boutons au plus, et tout défile dessous. */
export function CardScreen({
  title,
  onClose,
  actions,
  className,
  children,
}: {
  title: string;
  onClose: () => void;
  actions?: ReactNode;
  /** Le niveau de la couche (`z-…`) : la collection s'ouvre aussi par-dessus une séance. */
  className: string;
  children: ReactNode;
}) {
  useBodyScrollLock();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn("fixed inset-0 bg-background", className)}
        // Un clic traverse les portails React : il ne doit jamais fermer l'écran du dessous.
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-gradient-glow"
        />
        <div
          data-card-scroll
          className="relative mx-auto h-full w-full max-w-[430px] overflow-y-auto overscroll-contain px-5"
          style={
            {
              "--screen-top": "max(1.25rem, calc(env(safe-area-inset-top) + 0.5rem))",
              paddingTop: "var(--screen-top)",
              paddingBottom:
                "calc(2rem + env(safe-area-inset-bottom) + var(--keyboard-inset, 0px))",
            } as CSSProperties
          }
        >
          <header className="relative z-30 flex h-12 items-center gap-2.5">
            <HeaderButton label="Retour" onClick={onClose}>
              <ArrowLeft aria-hidden className="h-5 w-5" />
            </HeaderButton>
            <h1 className="min-w-0 flex-1 truncate text-[28px] font-extrabold tracking-tight">
              {title}
            </h1>
            {actions}
          </header>
          {children}
        </div>
      </div>
    </Portal>
  );
}
