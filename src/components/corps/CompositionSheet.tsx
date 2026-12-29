import { useMemo, useState } from "react";
import { Camera, History, Ruler, Scale } from "lucide-react";
import { longDate } from "@/components/corps/chartAxis";
import { Facts } from "@/components/corps/Facts";
import { MeasureChart } from "@/components/corps/MeasureChart";
import { MeasureForm } from "@/components/corps/MeasureForm";
import { EstimateBodyFatSheet } from "@/components/fitness/EstimateBodyFatSheet";
import { EstimatePhotoBodyFatSheet } from "@/components/fitness/EstimatePhotoBodyFatSheet";
import { MetabolicProfileSheet } from "@/components/fitness/MetabolicProfileSheet";
import { DragSheet } from "@/components/shared/DragSheet";
import { Sheet } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import type { Corps } from "@/hooks/useCorps";
import { addDaysYMD } from "@/lib/dates";
import {
  computeFatMass,
  computeLeanMass,
  CONFIDENCE_LABELS,
  describeBodyFatSource,
} from "@/lib/fitness/bodyComposition";
import { describeCortexBodyFatSources } from "@/lib/fitness/cortexBodyFat";
import { bmiCategory } from "@/lib/fitness/metabolism";
import { formatWeightKg as format, measureSeries } from "@/lib/fitness/weightLog";

const BMI_LABELS: Record<ReturnType<typeof bmiCategory>, string> = {
  insuffisance: "insuffisance pondérale",
  normal: "corpulence normale",
  surpoids: "surpoids",
  obesite: "obésité",
};
const YEAR = 365;

type Panel = "tape" | "photos" | "device";

/**
 * La masse grasse : la dernière mesure, ce qu'elle représente en kilos, et trois façons d'en refaire
 * une. L'estimation de l'app (mètre et photos seulement) reste à part de ce que dit un appareil.
 */
export function CompositionSheet({
  open,
  corps,
  onHistory,
  onClose,
}: {
  open: boolean;
  corps: Corps;
  onHistory: () => void;
  onClose: () => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const { rows, today, bodyFat, lastWeighIn, facts } = corps;
  const { bmi, composition } = facts.body;

  const values = useMemo(
    () => measureSeries(rows, "body_fat", addDaysYMD(today, -YEAR)),
    [rows, today],
  );
  const lastRow = bodyFat && rows.find((row) => row.date === bodyFat.date && row.body_fat != null);
  const weightThen = lastRow?.weight ?? null;
  const source = lastRow ? describeBodyFatSource(lastRow) : null;
  const { sex, heightCm } = facts.profile;
  const lines = [
    { label: "Gras", kg: computeFatMass(weightThen, bodyFat?.value) },
    { label: "Le reste : muscle, os, eau", kg: computeLeanMass(weightThen, bodyFat?.value) },
  ].flatMap(({ label, kg }) => (kg === null ? [] : [{ label, value: `${format(kg)} kg` }]));
  if (bmi !== null) {
    lines.push({ label: `IMC, ${BMI_LABELS[bmiCategory(bmi)]}`, value: format(bmi) });
  }

  return (
    <>
      <DragSheet
        open={open}
        title="Masse grasse"
        subtitle={
          bodyFat
            ? `${format(bodyFat.value)} % le ${longDate(bodyFat.date)}${source ? `, ${source}` : ""}`
            : "Pas encore mesurée"
        }
        onClose={onClose}
      >
        <div className="flex flex-col gap-5 pb-4">
          {lines.length > 0 && <Facts facts={lines} />}

          {composition && (
            <div className="rounded-2xl bg-white/[0.05] p-3.5">
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-bold">Estimation de l'app</span>
                <span className="font-card text-[26px] font-extrabold leading-none text-primary-glow">
                  {composition.isRange
                    ? `${format(composition.bodyFatMinPercent)} à ${format(composition.bodyFatMaxPercent)} %`
                    : `${format(composition.bodyFatPercent)} %`}
                </span>
              </p>
              <p className={`mt-1.5 ${SOFT_TEXT}`}>
                {describeCortexBodyFatSources(composition.methodsUsed)},{" "}
                {CONFIDENCE_LABELS[composition.confidence].toLowerCase()}.
                {composition.disagreement &&
                  " Le mètre et les photos ne disent pas la même chose : la fourchette est élargie."}
              </p>
            </div>
          )}

          <Rows>
            <Row
              icon={Ruler}
              title="La calculer au mètre"
              detail="Tour de taille et tour de cou"
              onClick={() => setPanel("tape")}
            />
            <Row
              icon={Camera}
              title="L'estimer en photos"
              detail="Face et profil, une fourchette indicative"
              onClick={() => setPanel("photos")}
            />
            <Row
              icon={Scale}
              title="Noter celle d'un appareil"
              detail="Balance, DEXA"
              onClick={() => setPanel("device")}
            />
          </Rows>

          {values.length > 1 && (
            <MeasureChart name="Masse grasse" unit="%" values={values} today={today} />
          )}
          <Rows>
            <Row icon={History} title="Toutes mes mesures" onClick={onHistory} />
          </Rows>
        </div>
      </DragSheet>

      {/* Sans le sexe ni la taille, la formule ne donne rien : on les demande d'abord. */}
      {panel === "tape" &&
        (sex !== null && heightCm !== null ? (
          <EstimateBodyFatSheet
            sex={sex}
            heightCm={heightCm}
            latestWeightKg={lastWeighIn?.weightKg ?? null}
            onClose={close}
          />
        ) : (
          <MetabolicProfileSheet current={facts.profile} onClose={close} />
        ))}
      {panel === "photos" && (
        <EstimatePhotoBodyFatSheet latestWeightKg={lastWeighIn?.weightKg ?? null} onClose={close} />
      )}
      {panel === "device" && (
        <Sheet title="Masse grasse" onClose={close}>
          <MeasureForm
            field="body_fat"
            last={bodyFat}
            today={today}
            lastWeightKg={lastWeighIn?.weightKg ?? null}
            onSaved={close}
          />
        </Sheet>
      )}
    </>
  );
}
