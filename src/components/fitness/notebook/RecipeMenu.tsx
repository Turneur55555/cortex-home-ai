import { Copy, Info, Pencil, RefreshCw, Sparkles, Tags, Trash2 } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { Row, Rows } from "@/components/shared/Rows";

/** Ce qui s'ouvre depuis la page d'une recette. */
export type RecipeAction =
  | "edit"
  | "variants"
  | "labels"
  | "origin"
  | "reanalysis"
  | "duplicate"
  | "delete";

/** Tout ce qu'on peut faire d'une recette, en dehors de la noter. */
export function RecipeMenu({
  open,
  title,
  hasVideo,
  onChoose,
  onClose,
}: {
  open: boolean;
  title: string;
  hasVideo: boolean;
  onChoose: (action: RecipeAction) => void;
  onClose: () => void;
}) {
  const choose = (action: RecipeAction) => () => onChoose(action);
  return (
    <DragSheet open={open} title={title} onClose={onClose}>
      <Rows>
        <Row
          icon={Pencil}
          title="Modifier"
          detail="Nom, quantités, valeurs, étapes"
          onClick={choose("edit")}
        />
        <Row
          icon={Sparkles}
          title="Proposer des variantes"
          detail="Sans lait, plus protéinée, à ton idée"
          onClick={choose("variants")}
        />
        <Row icon={Tags} title="Étiquettes et collections" onClick={choose("labels")} />
        <Row icon={Info} title="D'où elle vient" onClick={choose("origin")} />
        {hasVideo && (
          <Row icon={RefreshCw} title="Réanalyser la vidéo" onClick={choose("reanalysis")} />
        )}
        <Row icon={Copy} title="Dupliquer" onClick={choose("duplicate")} />
        <Row danger icon={Trash2} title="Supprimer" onClick={choose("delete")} />
      </Rows>
    </DragSheet>
  );
}
