import { Dumbbell } from "lucide-react";
import { cn } from "@/lib/utils";

/** L'image d'un exercice dans le programme : son dessin, la photo du joueur, ou un haltère. */
export function ExercisePicture({ image, className }: { image: string | null; className: string }) {
  return image ? (
    <img
      src={image}
      alt=""
      loading="lazy"
      className={cn("shrink-0 bg-white object-cover", className)}
    />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center bg-white/[0.09]", className)}>
      <Dumbbell aria-hidden className="h-5 w-5 text-white/45" />
    </span>
  );
}
