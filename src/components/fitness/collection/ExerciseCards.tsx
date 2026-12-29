import type { ReactNode } from "react";
import { Dumbbell } from "lucide-react";
import type { DeckCard } from "@/lib/fitness/exerciseDeck";
import { exerciseGoldImage } from "@/lib/fitness/exerciseLibrary";
import { cn } from "@/lib/utils";

/** L'exercice sur fond noir ; hors de la bibliothèque, la photo du joueur, sinon un haltère. */
function Picture({
  name,
  photo,
  ghost = false,
}: {
  name: string;
  photo?: string | null;
  ghost?: boolean;
}) {
  const image = exerciseGoldImage(name);
  const className = ghost ? "h-[84%] w-[84%] opacity-[0.36] grayscale" : "h-[132px] w-[132px]";
  if (image) {
    return (
      <img
        src={image}
        alt=""
        loading="lazy"
        draggable={false}
        className={cn(className, "object-contain")}
      />
    );
  }
  if (photo) {
    return (
      <img
        src={photo}
        alt=""
        loading="lazy"
        draggable={false}
        className={cn(className, "rounded-2xl object-cover")}
      />
    );
  }
  return (
    <span className={cn(className, "flex items-center justify-center")}>
      <Dumbbell aria-hidden className="h-12 w-12 text-primary-bright" strokeWidth={1.5} />
    </span>
  );
}

/** Une carte gagnée : le record, le geste, le nombre de séances. */
export function PlayedCard({
  card,
  bright,
  photo,
  menu,
  onOpen,
}: {
  card: DeckCard;
  /** Une des trois plus jouées. */
  bright: boolean;
  photo?: string | null;
  menu: ReactNode;
  onOpen: () => void;
}) {
  return (
    <li className="relative">
      <button
        type="button"
        onClick={onOpen}
        data-tone={bright ? "bright" : undefined}
        className="cut-card block h-[250px] w-full active:scale-[0.98]"
      >
        <span className="cut-card-face relative flex h-full flex-col items-center">
          {card.best && (
            <span className="absolute left-3.5 top-3.5 z-10 text-left">
              <span
                className={cn(
                  "block font-card text-[40px] font-extrabold leading-[0.86]",
                  bright && "text-primary-glow",
                )}
              >
                {card.best.value}
              </span>
              <span className="text-[12px] font-bold text-[#c3c3cf]">{card.best.unit}</span>
            </span>
          )}
          <span className="ml-3 mt-[42px] block">
            <Picture name={card.name} photo={photo} />
          </span>
          <span className="line-clamp-2 px-3 text-center font-card text-[19px] font-extrabold leading-[1.02] first-letter:uppercase">
            {card.name}
          </span>
          <span className="mt-1 text-[11.5px] font-semibold text-primary-bright">
            {card.times} fois
          </span>
        </span>
      </button>
      <div className="absolute right-3 top-2.5">{menu}</div>
    </li>
  );
}

/** Une carte jamais jouée : le geste en gris, et son nom. */
export function GhostCard({
  name,
  photo,
  menu,
  onOpen,
}: {
  name: string;
  photo?: string | null;
  menu: ReactNode;
  onOpen: () => void;
}) {
  return (
    <li className="relative min-w-0">
      <button type="button" onClick={onOpen} className="block w-full text-left active:opacity-70">
        <span className="flex aspect-square w-full items-center justify-center rounded-[18px] border border-dashed border-white/[0.15] bg-[#0c0b11]">
          <Picture name={name} photo={photo} ghost />
        </span>
        <span className="mt-1.5 line-clamp-3 text-[12px] font-semibold leading-[1.3] text-[#a3a3b3]">
          {name}
        </span>
      </button>
      <div className="absolute right-0 top-0">{menu}</div>
    </li>
  );
}
