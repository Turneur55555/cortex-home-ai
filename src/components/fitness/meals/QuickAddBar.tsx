import { Camera, Mic, Search } from "lucide-react";
import { SOFT_BUTTON } from "@/components/shared/noteStyles";

/** Noter un repas en photo, à la voix ou en cherchant l'aliment. */
export function QuickAddBar({
  meal,
  onPhoto,
  onDictate,
  onSearch,
}: {
  /** Le repas visé, pour les lecteurs d'écran : la barre existe en plusieurs endroits. */
  meal?: string;
  onPhoto: () => void;
  onDictate: () => void;
  onSearch: () => void;
}) {
  const actions = [
    { label: "Photo", icon: Camera, onClick: onPhoto },
    { label: "Dicter", icon: Mic, onClick: onDictate },
    { label: "Chercher", icon: Search, onClick: onSearch },
  ];
  return (
    <div className="flex gap-2">
      {actions.map(({ label, icon: Icon, onClick }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          aria-label={meal ? `${label} : ${meal}` : undefined}
          className={`${SOFT_BUTTON} h-12 flex-1 gap-2 px-0 text-sm`}
        >
          <Icon aria-hidden className="h-[18px] w-[18px]" />
          {label}
        </button>
      ))}
    </div>
  );
}
