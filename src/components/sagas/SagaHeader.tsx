import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

export const HEADER_ICON =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.11] active:scale-95";
export const SAGA_PAGE =
  "flex flex-1 flex-col px-5 pb-6 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))]";

export function SagaHeader({
  title,
  back,
  children,
}: {
  title: string;
  back: LinkProps;
  children?: ReactNode;
}) {
  return (
    <header className="flex h-12 items-center gap-2.5">
      <Link {...back} aria-label="Retour" className={HEADER_ICON}>
        <ArrowLeft aria-hidden className="h-5 w-5" />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-[28px] font-extrabold tracking-tight">{title}</h1>
      {children}
    </header>
  );
}
