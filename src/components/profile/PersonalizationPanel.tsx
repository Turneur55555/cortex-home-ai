import { useState } from "react";
import { Ruler, Sparkles, UserRound, Vibrate } from "lucide-react";
import { toast } from "sonner";
import { AppSheet } from "@/components/profile/AppSheet";
import { OneFieldForm } from "@/components/profile/OneFieldForm";
import { ProfilePhoto } from "@/components/profile/ProfilePhoto";
import { Row, Rows } from "@/components/shared/Rows";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/useProfile";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import { isHapticsEnabled, setHapticsEnabled } from "@/lib/haptics";

const NAME_MIN = 3;
const NAME_MAX = 20;
const HEIGHT_MIN = 100;
const HEIGHT_MAX = 250;

/** Un iPhone ne sait pas vibrer depuis une page web : l'interrupteur n'y ferait rien. */
const CAN_VIBRATE = typeof navigator !== "undefined" && "vibrate" in navigator;

/** Réglages › Toi. */
export function PersonalizationPanel() {
  const { user } = useAuth();
  const { pseudo, updatePseudo } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const { prefs, update } = useUserPreferences();
  const [haptics, setHaptics] = useState(isHapticsEnabled);
  const [sheet, setSheet] = useState<"identity" | "height" | null>(null);
  const close = () => setSheet(null);

  return (
    <>
      <Rows title="Toi">
        <Row
          icon={UserRound}
          title="Photo et nom"
          value={<span className="block max-w-[140px] truncate">{pseudo}</span>}
          onClick={() => setSheet("identity")}
        />
        <Row
          icon={Ruler}
          title="Taille"
          value={prefs.height_cm != null ? `${prefs.height_cm} cm` : "À remplir"}
          onClick={() => setSheet("height")}
        />
        <Row icon={Sparkles} title="Animations">
          <Switch
            checked={prefs.animations_enabled}
            onCheckedChange={(checked) => void update({ animations_enabled: checked })}
          />
        </Row>
        {CAN_VIBRATE && (
          <Row icon={Vibrate} title="Vibrations">
            <Switch
              checked={haptics}
              onCheckedChange={(checked) => {
                setHaptics(checked);
                setHapticsEnabled(checked);
              }}
            />
          </Row>
        )}
      </Rows>

      <AppSheet
        open={sheet === "identity"}
        onOpenChange={close}
        title="Photo et nom"
        size="compact"
      >
        <div className="flex justify-center pb-5 pt-2">
          <ProfilePhoto size={96} />
        </div>
        <OneFieldForm
          label="Ton nom"
          initial={pseudo}
          maxLength={NAME_MAX}
          check={(text) =>
            text.length < NAME_MIN
              ? `Il faut au moins ${NAME_MIN} lettres.`
              : text.length > NAME_MAX
                ? `${NAME_MAX} lettres au maximum.`
                : null
          }
          onSave={async (text) => {
            await updatePseudo(text);
            toast.success("Nom enregistré");
            close();
          }}
        />
      </AppSheet>

      <AppSheet
        open={sheet === "height"}
        onOpenChange={close}
        title="Taille"
        description="Elle sert à estimer ce que tu dépenses."
        size="compact"
      >
        <OneFieldForm
          label="Ta taille en centimètres"
          initial={prefs.height_cm != null ? String(prefs.height_cm) : ""}
          inputMode="decimal"
          check={(text) => {
            const height = parseHeight(text);
            return height === null || (height >= HEIGHT_MIN && height <= HEIGHT_MAX)
              ? null
              : `Indique une taille entre ${HEIGHT_MIN} et ${HEIGHT_MAX} cm.`;
          }}
          onSave={async (text) => {
            await update({ height_cm: parseHeight(text) });
            close();
          }}
        />
      </AppSheet>
    </>
  );
}

/** « 173 », « 173,5 » ; vide : `null`, la taille s'efface. */
const parseHeight = (text: string) => (text === "" ? null : Number(text.replace(",", ".")));
