import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

/** Lien « ‹ Page précédente » en tête d'écran. Se touche sur 44 pixels, sans rien décaler. */
export function BackLink({
  to,
  search,
  label,
}: Pick<LinkProps, "to" | "search"> & { label: string }) {
  return (
    <Link
      to={to}
      search={search}
      className="relative mb-3 inline-flex items-center gap-1 after:absolute after:-inset-x-3 after:-inset-y-3.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ChevronLeft className="h-3.5 w-3.5" />
      {label}
    </Link>
  );
}
