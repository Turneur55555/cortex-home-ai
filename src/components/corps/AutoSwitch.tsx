import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Switch } from "@/components/ui/switch";

/** Un réglage que l'app peut tenir seule. L'activer demande une confirmation, le couper non. */
export function AutoSwitch({
  title,
  detail,
  isOn,
  confirmTitle,
  confirmMessage,
  onChange,
}: {
  title: string;
  detail: string;
  isOn: boolean;
  confirmTitle: string;
  confirmMessage: string;
  onChange: (isOn: boolean) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <label className="mt-3 flex min-h-[56px] items-center gap-3 border-t border-white/[0.07] pt-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold">{title}</span>
          <span className="block text-[12.5px] leading-snug text-[#a3a3b3]">{detail}</span>
        </span>
        <Switch
          checked={isOn}
          onCheckedChange={(next) => (next ? setConfirming(true) : onChange(false))}
        />
      </label>
      {confirming && (
        <ConfirmDialog
          title={confirmTitle}
          message={confirmMessage}
          confirmLabel="Activer"
          destructive={false}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            onChange(true);
          }}
        />
      )}
    </>
  );
}
