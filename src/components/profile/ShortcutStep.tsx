import type { ReactNode } from "react";
import { SOFT_TEXT } from "@/components/shared/noteStyles";

/** Le nom exact d'un bouton ou d'un réglage de l'iPhone. */
export const B = ({ children }: { children: ReactNode }) => (
  <strong className="font-semibold text-foreground">{children}</strong>
);

/** Une étape numérotée pour régler un raccourci de l'iPhone. */
export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-xs font-bold tabular-nums text-primary-bright"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[13.5px] font-bold leading-6">{title}</h4>
        <div className={SOFT_TEXT}>{children}</div>
      </div>
    </li>
  );
}
