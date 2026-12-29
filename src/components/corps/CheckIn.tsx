import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { shortDate } from "@/components/corps/chartAxis";
import { GoldBody } from "@/components/corps/GoldBody";
import { Portal } from "@/components/Portal";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useAuth } from "@/hooks/use-auth";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useAddBodyMeasurement } from "@/hooks/useBodyTracking";
import type { Corps } from "@/hooks/useCorps";
import {
  CHECK_IN_FIELDS,
  checkInRow,
  fatFromTape,
  lastKnownMeasures,
  type CheckInDraft,
  type CheckInValues,
} from "@/lib/fitness/checkIn";
import { MEASURES, parseMeasureOf, type MeasureField } from "@/lib/fitness/bodyMeasures";
import { formatSignedKg, formatWeightKg, type DatedValue } from "@/lib/fitness/weightLog";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";
import { cn } from "@/lib/utils";

const DRAFT = "check_in";
const FIELDS: readonly MeasureField[] = CHECK_IN_FIELDS;
const ALL_FIELDS: readonly MeasureField[] = [...CHECK_IN_FIELDS, "body_fat", "muscle_mass"];
/** Les mesures, puis la masse grasse, puis le récapitulatif. */
const FAT_STEP = FIELDS.length;
const RECAP_STEP = FIELDS.length + 1;
/** Au-delà, une faute de frappe est plus probable qu'un vrai changement. */
const SURPRISE = 0.1;

interface Ring {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tilt?: number;
}
/** Où passe le mètre, dans le repère de la silhouette (100 × 200). */
const RINGS: Partial<Record<MeasureField, Ring>> = {
  neck: { cx: 50, cy: 30, rx: 8, ry: 2.4 },
  chest: { cx: 50, cy: 51, rx: 21, ry: 4.6 },
  waist: { cx: 50, cy: 82, rx: 16.5, ry: 3.8 },
  hips: { cx: 50, cy: 104, rx: 21, ry: 4.6 },
  left_arm: { cx: 78.5, cy: 58, rx: 7.4, ry: 2.4, tilt: 24 },
  right_arm: { cx: 21.5, cy: 58, rx: 7.4, ry: 2.4, tilt: -24 },
  left_thigh: { cx: 67, cy: 122, rx: 9.6, ry: 2.8 },
  right_thigh: { cx: 33, cy: 122, rx: 9.6, ry: 2.8 },
};
const ZOOM = 1.55;

/**
 * « Faire le point » : une mesure à la fois, avec l'endroit où poser le mètre. Le brouillon reste sur
 * l'appareil jusqu'à l'enregistrement, qui écrit une seule ligne.
 */
export function CheckIn({ corps, onClose }: { corps: Corps; onClose: () => void }) {
  useBodyScrollLock();
  const { rows, today, facts } = corps;
  const userId = useAuth().user?.id ?? null;
  const add = useAddBodyMeasurement();
  const [draft, setDraft] = useState<CheckInDraft>(() => {
    const known = readLastKnown<CheckInDraft | null>(userId, DRAFT)?.data;
    return known?.date === today ? known : { date: today, step: 0, values: {} };
  });
  const { step, values } = draft;
  const last = useMemo(() => lastKnownMeasures(rows, ALL_FIELDS), [rows]);
  const { heightCm, sex } = facts.profile;
  const context = { heightCm, sex };

  const save = (next: CheckInDraft | null) => {
    if (next) setDraft(next);
    if (userId) writeLastKnown(userId, DRAFT, next);
  };
  const go = (to: number, patch: CheckInValues = {}) =>
    save({ ...draft, step: to, values: clean({ ...values, ...patch }) });
  const finish = () =>
    add.mutate(checkInRow(draft.date, values, context), {
      onSuccess: () => {
        save(null);
        onClose();
      },
    });

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Faire le point"
        className="fixed inset-0 z-50 flex justify-center bg-[#05050a] duration-200 animate-in slide-in-from-bottom"
      >
        <div
          className="flex w-full max-w-[430px] flex-col bg-[radial-gradient(circle_at_50%_-40px,rgba(202,164,18,0.55),transparent_340px)] px-5"
          style={{
            paddingTop: "max(0.75rem, env(safe-area-inset-top))",
            paddingBottom:
              "calc(var(--keyboard-inset, 0px) + max(1rem, env(safe-area-inset-bottom)))",
          }}
        >
          <header className="flex items-center gap-3">
            <RoundButton label="Revenir" disabled={step === 0} onClick={() => go(step - 1)}>
              <ArrowLeft aria-hidden className="h-5 w-5" />
            </RoundButton>
            <div
              role="progressbar"
              aria-label="Avancement"
              aria-valuemin={1}
              aria-valuemax={RECAP_STEP + 1}
              aria-valuenow={step + 1}
              className="flex flex-1 gap-1"
            >
              {Array.from({ length: RECAP_STEP + 1 }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    index <= step ? "bg-primary-glow" : "bg-white/15",
                  )}
                />
              ))}
            </div>
            <RoundButton label="Fermer" onClick={onClose}>
              <X aria-hidden className="h-5 w-5" />
            </RoundButton>
          </header>

          {step < FAT_STEP ? (
            <TapeStep
              field={FIELDS[step]}
              value={values[FIELDS[step]]}
              last={last.get(FIELDS[step])}
              onNext={(value) => go(step + 1, { [FIELDS[step]]: value })}
            />
          ) : step === FAT_STEP ? (
            <FatStep
              estimated={fatFromTape(values, context)}
              values={values}
              last={last}
              onNext={(patch) => go(step + 1, patch)}
            />
          ) : (
            <Recap
              values={values}
              estimated={fatFromTape(values, context)}
              last={last}
              pending={add.isPending}
              onSave={finish}
            />
          )}
        </div>
      </div>
    </Portal>
  );
}

/** Une mesure passée disparaît du brouillon au lieu d'y rester vide. */
const clean = (values: CheckInValues): CheckInValues =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));

function RoundButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.11] active:scale-95 disabled:invisible"
    >
      {children}
    </button>
  );
}

/** Une mesure : où poser le mètre, la dernière valeur, et le chiffre. Le champ garde le clavier ouvert. */
function TapeStep({
  field,
  value,
  last,
  onNext,
}: {
  field: MeasureField;
  value: number | undefined;
  last: DatedValue | undefined;
  onNext: (value: number | undefined) => void;
}) {
  const { label, unit, min, max, hint } = MEASURES[field];
  const initial = value === undefined ? "" : formatWeightKg(value);
  const [typed, setTyped] = useState({ field, text: initial });
  const [notice, setNotice] = useState<{ text: string; value: number | null } | null>(null);
  // Le même champ sert à toutes les mesures : iPhone referme le clavier si on en monte un autre.
  if (typed.field !== field) {
    setTyped({ field, text: initial });
    setNotice(null);
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed.text.trim() === "") return onNext(undefined);
    const read = parseMeasureOf(field, typed.text);
    if (read === null) {
      setNotice({ text: `Entre ${min} et ${max} ${unit}.`, value: null });
      return;
    }
    const change = last ? read - last.value : 0;
    if (last && Math.abs(change) > last.value * SURPRISE && notice?.value !== read) {
      const more = `${formatWeightKg(Math.abs(change))} ${unit} de ${change > 0 ? "plus" : "moins"}`;
      setNotice({ text: `${more} que le ${shortDate(last.date)} : c'est bien ça ?`, value: read });
      return;
    }
    onNext(read);
  };
  const isEmpty = typed.text.trim() === "";

  return (
    <>
      <Figure field={field} />
      <form noValidate onSubmit={submit} className="shrink-0 text-center">
        <h1 className="font-card text-[46px] font-black leading-[0.95]">{label}</h1>
        <p className={`mx-auto mt-2.5 max-w-[310px] text-balance ${SOFT_TEXT}`}>{hint}</p>
        <label className="mt-3 flex items-baseline justify-center gap-2">
          <span className="sr-only">
            {label} en {unit}
          </span>
          <input
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            value={typed.text}
            placeholder={last ? formatWeightKg(last.value) : "0"}
            onChange={(event) => {
              setTyped({ field, text: event.target.value });
              setNotice(null);
            }}
            className="w-[168px] bg-transparent text-right font-card text-[72px] font-extrabold leading-none text-primary-glow outline-none placeholder:text-white/20"
          />
          <span className="w-[72px] text-left font-card text-[28px] font-bold text-[#c3c3cf]">
            {unit}
          </span>
        </label>
        <p
          role={notice ? "alert" : undefined}
          className={cn("mt-1 min-h-5 text-[13px]", notice ? "text-warning" : "text-[#a3a3b3]")}
        >
          {notice?.text ??
            (last && `${formatWeightKg(last.value)} ${unit} le ${shortDate(last.date)}`)}
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => onNext(undefined)}
            className={cn(SOFT_BUTTON, "h-[50px] flex-1 text-[15px]")}
          >
            Passer
          </button>
          <button
            type="submit"
            disabled={isEmpty}
            className={cn(MAIN_BUTTON, "h-[50px] flex-[2] text-[15px]")}
          >
            {notice?.value != null ? "Oui, c'est ça" : "Suivant"}
          </button>
        </div>
      </form>
    </>
  );
}

/** La silhouette s'approche de l'endroit à mesurer, le mètre autour. */
function Figure({ field }: { field: MeasureField }) {
  const ring = RINGS[field];
  const move = ring
    ? `translate(${(50 - ring.cx) * ZOOM}%, ${(50 - ring.cy / 2) * ZOOM}%) scale(${ZOOM})`
    : undefined;
  return (
    <div className="-mx-5 flex min-h-0 flex-1 justify-center overflow-hidden py-3 [mask-image:linear-gradient(transparent,black_10%,black_88%,transparent)]">
      <div
        className="aspect-[1/2] h-full transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: move }}
      >
        <GoldBody id="point-gold">
          {ring && (
            <g
              fill="none"
              transform={ring.tilt ? `rotate(${ring.tilt} ${ring.cx} ${ring.cy})` : undefined}
            >
              {/* Le mètre passe derrière le corps, puis devant. */}
              <path d={halfRing(ring, "back")} stroke="#fff" strokeWidth="1.3" opacity="0.45" />
              <path d={halfRing(ring, "front")} stroke="#05050a" strokeWidth="3.2" />
              <path d={halfRing(ring, "front")} stroke="#fff" strokeWidth="1.6" />
            </g>
          )}
        </GoldBody>
      </div>
    </div>
  );
}

const halfRing = ({ cx, cy, rx, ry }: Ring, side: "back" | "front") =>
  `M${cx - rx} ${cy}A${rx} ${ry} 0 0 ${side === "back" ? 1 : 0} ${cx + rx} ${cy}`;

/** La masse grasse : calculée au mètre quand c'est possible, ou ce que la balance affiche. */
function FatStep({
  estimated,
  values,
  last,
  onNext,
}: {
  estimated: number | null;
  values: CheckInValues;
  last: ReadonlyMap<MeasureField, DatedValue>;
  onNext: (patch: CheckInValues) => void;
}) {
  const start = (field: MeasureField) =>
    values[field] === undefined ? "" : formatWeightKg(values[field]);
  const [text, setText] = useState({
    body_fat: start("body_fat"),
    muscle_mass: start("muscle_mass"),
  });
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const patch: CheckInValues = { body_fat: undefined, muscle_mass: undefined };
    for (const field of ["body_fat", "muscle_mass"] as const) {
      if (text[field].trim() === "") continue;
      const read = parseMeasureOf(field, text[field]);
      if (read === null) {
        const { label, min, max, unit } = MEASURES[field];
        setProblem(`${label} : entre ${min} et ${max} ${unit}.`);
        return;
      }
      patch[field] = read;
    }
    onNext(patch);
  };

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pt-8">
        <h1 className="text-center font-card text-[46px] font-black leading-[0.95]">
          Masse grasse
        </h1>
        {estimated !== null ? (
          <div className="mt-5 text-center">
            <p className="font-card text-[72px] font-extrabold leading-none text-primary-glow">
              ≈ {formatWeightKg(estimated)}
              <span className="ml-1 text-[34px]">%</span>
            </p>
            <p className={`mt-1.5 ${SOFT_TEXT}`}>avec ta taille et ton cou, à 3 ou 4 points près</p>
          </div>
        ) : (
          <p className={`mx-auto mt-2 max-w-[300px] text-center ${SOFT_TEXT}`}>
            Avec ta taille et ton cou, l'app peut la calculer. Sinon, recopie ce qu'affiche ta
            balance.
          </p>
        )}
        <p className="mt-8 text-[14px] font-bold">Ta balance affiche</p>
        {(["body_fat", "muscle_mass"] as const).map((field) => {
          const { label, unit } = MEASURES[field];
          const before = last.get(field);
          return (
            <label
              key={field}
              className="flex min-h-[62px] items-center gap-3 border-t border-white/[0.09] first-of-type:mt-2"
            >
              <span className="flex-1 text-[14.5px]">
                {label}
                {before && (
                  <span className="block text-[12.5px] text-[#a3a3b3]">
                    {formatWeightKg(before.value)} {unit} le {shortDate(before.date)}
                  </span>
                )}
              </span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={text[field]}
                placeholder="?"
                onChange={(event) => {
                  setText((known) => ({ ...known, [field]: event.target.value }));
                  setProblem(null);
                }}
                className="h-12 w-[92px] rounded-2xl bg-white/[0.07] text-center font-card text-[28px] font-extrabold outline-none placeholder:text-white/25 focus:ring-1 focus:ring-primary-glow/60"
              />
              <span className="w-6 text-[14px] text-[#c3c3cf]">{unit}</span>
            </label>
          );
        })}
        {problem && (
          <p role="alert" className="mt-2 text-[13px] text-warning">
            {problem}
          </p>
        )}
      </div>
      <button
        type="submit"
        className={cn(MAIN_BUTTON, "mt-3 h-[50px] w-full shrink-0 text-[15px]")}
      >
        Suivant
      </button>
    </form>
  );
}

/** Ce qui sera enregistré, et ce qui a bougé depuis la dernière fois. */
function Recap({
  values,
  estimated,
  last,
  pending,
  onSave,
}: {
  values: CheckInValues;
  estimated: number | null;
  last: ReadonlyMap<MeasureField, DatedValue>;
  pending: boolean;
  onSave: () => void;
}) {
  const shown: CheckInValues = {
    ...values,
    ...(values.body_fat === undefined && estimated !== null && { body_fat: estimated }),
  };
  const measured = ALL_FIELDS.filter((field) => shown[field] !== undefined);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pt-8">
        <h1 className="text-center font-card text-[46px] font-black leading-[0.95]">
          {measured.length > 0 ? "Ton point" : "Rien de noté"}
        </h1>
        {measured.length === 0 && (
          <p className={`mt-2 text-center ${SOFT_TEXT}`}>
            Reviens en arrière pour noter au moins une mesure.
          </p>
        )}
        <dl className="mt-5">
          {measured.map((field) => {
            const { label, unit } = MEASURES[field];
            const before = last.get(field);
            const value = shown[field]!;
            return (
              <div
                key={field}
                className="flex min-h-[54px] items-center gap-3 border-t border-white/[0.09] first:border-t-0"
              >
                <dt className="flex-1 text-[14.5px] font-semibold">
                  {label}
                  {before && (
                    <span className="block text-[12.5px] font-normal text-[#a3a3b3]">
                      {formatSignedKg(value - before.value)} depuis le {shortDate(before.date)}
                    </span>
                  )}
                </dt>
                <dd className="font-card text-[28px] font-extrabold leading-none">
                  {formatWeightKg(value)}{" "}
                  <span className="text-[17px] font-bold text-[#a3a3b3]">{unit}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      <button
        type="button"
        disabled={pending || measured.length === 0}
        onClick={onSave}
        className={cn(MAIN_BUTTON, "mt-3 h-[50px] w-full shrink-0 text-[15px]")}
      >
        Enregistrer
      </button>
    </div>
  );
}
