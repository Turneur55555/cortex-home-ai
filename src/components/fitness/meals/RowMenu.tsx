import { useState, type ComponentType, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { RAISED_SURFACE } from "@/components/shared/noteStyles";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Menu ⋯ d'un aliment ou d'un repas : un seul bouton par ligne, le nom garde la place de se lire.
 *
 * Rendu via Radix Popover (portail dans document.body) : la ligne d'un aliment
 * (SwipeableNutritionItem) et la carte des repas ont `overflow-hidden`, ce qui rognait les anciens
 * menus en `position: absolute`. Ne JAMAIS revenir à un menu non porté.
 */
export function RowMenu({
  label,
  disabled,
  className,
  children,
}: {
  label: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => e.stopPropagation()}
          aria-label={label}
          aria-haspopup="menu"
          className={cn(
            "flex shrink-0 items-center justify-center active:text-foreground disabled:opacity-60",
            className,
          )}
        >
          <MoreHorizontal aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        role="menu"
        align="end"
        sideOffset={2}
        // Un portail fait remonter ses événements dans l'arbre React : sans ceci, toucher le menu
        // toucherait aussi la ligne en dessous (modifier, glisser).
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(false);
        }}
        className={`${RAISED_SURFACE} w-64 rounded-2xl border border-white/[0.09] p-1.5 shadow-elevated`}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function MenuItem({
  icon: Icon,
  destructive = false,
  onClick,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  destructive?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold active:bg-white/[0.08]",
        destructive && "text-destructive",
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {children}
    </button>
  );
}
