import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { KICKER, PLAIN_CARD } from "@/components/shared/noteStyles";
import { cn } from "@/lib/utils";

const ROW = "flex min-h-[54px] w-full items-center gap-3 py-2 text-left";
const VALUE_TONES = {
  plain: "text-[#c3c3cf]",
  ok: "text-emerald-400",
  attention: "text-warning",
} as const;

export type RowTone = keyof typeof VALUE_TONES;

/** Une carte de lignes (Corps, Réglages, Chroniques), avec son titre au-dessus s'il en faut un. */
export function Rows({ title, children }: { title?: string; children: ReactNode }) {
  const card = <div className={`${PLAIN_CARD} divide-y divide-white/[0.07] py-1`}>{children}</div>;
  if (!title) return card;
  return (
    <section aria-label={title}>
      <h2 className={`${KICKER} mb-2.5 px-1`}>{title}</h2>
      {card}
    </section>
  );
}

/** Une ligne : elle mène ailleurs (`link`), ouvre un panneau (`onClick`), ou porte son réglage. */
export function Row({
  icon: Icon,
  title,
  detail,
  value,
  tone = "plain",
  danger = false,
  disabled = false,
  link,
  onClick,
  children,
}: {
  icon: LucideIcon;
  title: string;
  detail?: ReactNode;
  value?: ReactNode;
  tone?: RowTone;
  danger?: boolean;
  disabled?: boolean;
  link?: LinkProps;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const body = (
    <>
      <span
        aria-hidden
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07]",
          danger ? "text-destructive" : "text-primary-bright",
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm font-bold", danger && "text-destructive")}>{title}</span>
        {detail && <span className="block text-xs text-[#a9a9b8]">{detail}</span>}
      </span>
      {value && (
        <span className={cn("shrink-0 text-[13px] font-semibold", VALUE_TONES[tone])}>{value}</span>
      )}
      {children}
      {(link || (onClick && !danger)) && (
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a9a9b8]" />
      )}
    </>
  );
  if (link) {
    return (
      <Link {...link} className={ROW}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(ROW, "disabled:opacity-50")}
      >
        {body}
      </button>
    );
  }
  // Un interrupteur se bascule en touchant toute sa ligne.
  return children ? <label className={ROW}>{body}</label> : <div className={ROW}>{body}</div>;
}
