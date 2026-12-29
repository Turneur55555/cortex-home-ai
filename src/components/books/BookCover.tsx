import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Teinte stable par titre, pour une couverture de remplacement qui ne ressemble pas à un trou. */
function hueOf(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) h = (h * 31 + title.charCodeAt(i)) % 360;
  return h;
}

/**
 * Couverture d'une étape, dessinée comme un objet : dos ombré, coins légèrement arrondis, ombre
 * portée. Sans image (ou image cassée), une couverture typographique à la teinte du titre.
 */
export function BookCover({
  src,
  title,
  author,
  className,
  rounded = "rounded-[6px]",
}: {
  src: string | null;
  title: string;
  author?: string | null;
  className?: string;
  rounded?: string;
}) {
  const [current, setCurrent] = useState(src);
  useEffect(() => setCurrent(src), [src]);

  const hue = hueOf(title);

  return (
    // Le titre est toujours écrit à côté : l'image est muette pour un lecteur d'écran.
    <div
      aria-hidden
      className={cn(
        "relative aspect-[2/3] w-full overflow-hidden shadow-[0_12px_28px_-12px_rgba(0,0,0,0.9)] ring-1 ring-white/10",
        rounded,
        className,
      )}
    >
      {current ? (
        <img
          src={current}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setCurrent(null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full flex-col justify-between p-[10%] text-left [container-type:inline-size]"
          style={{
            background: `linear-gradient(160deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 50% 14%))`,
          }}
        >
          <span className="line-clamp-5 font-card text-[clamp(11px,17cqw,28px)] font-extrabold leading-[1.02] text-white/95">
            {title}
          </span>
          {author && (
            <span className="line-clamp-2 text-[clamp(7px,7cqw,11px)] font-medium uppercase tracking-[0.12em] text-white/60">
              {author}
            </span>
          )}
        </div>
      )}
      {/* Dos du livre + reflet : la couverture devient un objet. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-[7%] bg-gradient-to-r from-black/45 via-white/10 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/10"
      />
    </div>
  );
}

/** Fond d'ambiance : la couverture agrandie et floutée, fondue dans l'arrière-plan. */
export function BookBackdrop({ src, className }: { src: string | null; className?: string }) {
  if (!src) {
    return (
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_50%_0%,var(--primary-glow-soft),transparent_70%)]",
          className,
        )}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] overflow-hidden",
        className,
      )}
    >
      <img src={src} alt="" className="h-full w-full scale-125 object-cover opacity-55 blur-3xl" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/70 to-background" />
    </div>
  );
}
