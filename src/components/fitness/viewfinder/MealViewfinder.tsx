import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Bookmark, Camera, ChevronDown, Images, Loader2, Mic, X, Zap } from "lucide-react";
import type { ProductLabel } from "../../../../supabase/functions/_shared/product-label.ts";
import { Portal } from "@/components/Portal";
import { MealSelect } from "@/components/fitness/MealSelect";
import { kcal, weight } from "@/components/fitness/fridge/FridgeShelves";
import { SaveDishSheet } from "@/components/fitness/fridge/SaveDishSheet";
import { MealTray } from "@/components/fitness/meals/MealTray";
import { SOFT_BUTTON } from "@/components/shared/noteStyles";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useDictation } from "@/hooks/useDictation";
import { useMealRecognition, type Recognized } from "@/hooks/useMealRecognition";
import { useViewfinderCamera } from "@/hooks/useViewfinderCamera";
import { smallCopy, toPhoto, visibleFrame } from "@/lib/camera/frame";
import { readProductCode } from "@/lib/camera/productCode";
import { vibrate } from "@/lib/haptics";
import { loadImage } from "@/lib/image";
import { resolveAnalyzedMeal } from "@/lib/nutrition/aiMealGrounding";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros, fridgeEntry } from "@/lib/nutrition/fridge";
import { detectMealFromHour, MEAL_LABELS, type MealSlug } from "@/lib/nutrition/meals";
import { readTyped, type SeenFood } from "@/lib/nutrition/viewfinder";
import { cn } from "@/lib/utils";
import { ProductSheet } from "./ProductSheet";
import { SeenFoodSheet } from "./SeenFoodSheet";
import { Stage, type Photo } from "./Stage";

type Busy = "photo" | "text" | "product";
const WAITING: Record<Busy, string> = {
  photo: "Je regarde ta photo…",
  text: "Je lis ton repas…",
  product: "Je cherche ce produit…",
};
/** Sous cette confiance, l'IA hésite sur ce qu'elle voit : on le dit. */
const DOUBTFUL = 0.7;
/** Un produit resté devant la caméra n'est pas un second produit. */
const SAME_PRODUCT_MS = 2500;
/** Les boutons ronds à cheval sur le bas de l'image. */
const BUTTONS_HEIGHT = 92;
const GLASS =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 active:scale-95";

/**
 * « UN SEUL VISEUR » (choix de Nathan sur trois maquettes, 30/12/2026) : un plat, un code-barres ou une étiquette,
 * la même caméra reconnaît les trois, et la dictée s'ajoute à la même liste. Chaque aliment porte son étiquette sur
 * l'image ; un toucher corrige, « Noter » écrit le tout. Remplace trois écrans.
 */
export function MealViewfinder({
  initialMeal,
  startWith = "camera",
  left,
  pending,
  onNote,
  onClose,
}: {
  /** Le repas d'où l'on vient (« Dîner ») : il prime sur tout le reste. */
  initialMeal?: MealSlug | null;
  /** `voice` : on est venu parler, la caméra attend qu'on la demande. */
  startWith?: "camera" | "voice";
  /** Ce qu'il reste à manger ce jour-là ; `null` sans objectif. */
  left: { calories: number | null; proteins: number | null };
  pending: boolean;
  onNote: (meal: MealSlug, entries: ReturnType<typeof fridgeEntry>[]) => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const { readPhoto, readText, readCode } = useMealRecognition();
  const [meal, setMeal] = useState<MealSlug>(() => initialMeal ?? detectMealFromHour());
  const chosenMeal = useRef<MealSlug | null>(initialMeal ?? null);
  const [foods, setFoods] = useState<SeenFood[]>([]);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [wantsCamera, setWantsCamera] = useState(startWith === "camera");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [failure, setFailure] = useState<{ message: string; retry?: () => void } | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  const [product, setProduct] = useState<{ label: ProductLabel | null } | null>(null);
  const [editing, setEditing] = useState<SeenFood | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanned, setScanned] = useState<SeenFood | null>(null);
  const [pulse, setPulse] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const shotRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, top: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const stage = stageRef.current;
      const header = headerRef.current;
      if (stage && header)
        setSize({
          width: stage.clientWidth,
          height: stage.clientHeight,
          top: header.offsetTop + header.offsetHeight,
        });
    };
    measure();
    if (typeof ResizeObserver === "undefined" || !stageRef.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  // La photo précédente se libère quand une autre la remplace, ou quand on quitte.
  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);

  // Une réponse arrivée après une autre demande, ou après la fermeture, ne s'affiche plus.
  const turn = useRef(0);
  useEffect(() => () => void (turn.current += 1), []);
  const run = async <T,>(what: Busy, ask: () => Promise<T>, show: (answer: T) => void) => {
    const mine = ++turn.current;
    setBusy(what);
    setFailure(null);
    try {
      const answer = await ask();
      if (mine === turn.current) show(answer);
    } catch (error) {
      if (mine === turn.current)
        setFailure({
          message: error instanceof Error ? error.message : "Réessaie dans un instant.",
          retry: () => void run(what, ask, show),
        });
    } finally {
      if (mine === turn.current) setBusy(null);
    }
  };

  const add = (added: SeenFood[]) => {
    vibrate(30);
    setFoods((all) => [...all, ...added]);
  };
  const showAnswer = (trustGuess: boolean) => (answer: Recognized) => {
    // Une étiquette lue après un code inconnu : c'est celle de ce produit.
    if (answer.label) return setProduct({ label: answer.label });
    setConfidence(answer.confidence);
    setText("");
    setMeal(
      resolveAnalyzedMeal<MealSlug>({
        fromSlot: chosenMeal.current,
        aiGuess: answer.meal,
        byHour: detectMealFromHour(),
        trustAiGuess: trustGuess,
      }),
    );
    add(answer.foods);
  };

  const showProduct = (code: string) => (food: SeenFood | null) => {
    if (!food) return setUnknownCode(code);
    setScanned(food);
    add([food]);
  };
  const findProduct = (code: string) =>
    void run("product", () => readCode(code), showProduct(code));
  const sightings = useRef(new Map<string, number>());
  const onCode = (code: string) => {
    const now = Date.now();
    const before = sightings.current.get(code) ?? 0;
    sightings.current.set(code, now);
    if (now - before < SAME_PRODUCT_MS || foods.some((food) => food.code === code)) return;
    setPulse((n) => n + 1);
    findProduct(code);
  };
  useEffect(() => {
    if (!scanned) return;
    const timer = window.setTimeout(() => setScanned(null), 2400);
    return () => window.clearTimeout(timer);
  }, [scanned]);

  const layered = !!(product || editing || saving);
  const isFree = !photo && !busy && !layered && !unknownCode;
  const camera = useViewfinderCamera(wantsCamera, isFree ? onCode : null);
  const isBlind = camera.state === "refused";
  const filming = wantsCamera && !isBlind;

  const hear = (said: string) => void run("text", () => readText(said), showAnswer(true));
  const dictation = useDictation(
    hear,
    () => {
      setIsTyping(true);
      setFailure({ message: "Le micro ne répond pas ici. Écris, ou dicte avec celui du clavier." });
    },
    startWith === "voice",
  );

  /** Une photo prise ou choisie : un code-barres s'y cherche d'abord, l'IA regarde ensuite. */
  const lookAt = (picture: Blob) => {
    const hint = text.trim();
    setFailure(null);
    void run(
      "photo",
      async (): Promise<Recognized | { code: string; food: SeenFood | null }> => {
        const image = await loadImage(picture).catch(() => null);
        if (image) {
          setPhoto({
            url: URL.createObjectURL(picture),
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
          const code =
            (await readProductCode(smallCopy(image, 1400)).catch(() => null)) ??
            (await readProductCode(smallCopy(image, 1400, true)).catch(() => null));
          if (code) return { code, food: await readCode(code) };
        }
        return readPhoto(picture, hint);
      },
      (answer) =>
        "code" in answer ? showProduct(answer.code)(answer.food) : showAnswer(false)(answer),
    );
  };
  const shoot = async () => {
    if (isBlind) return shotRef.current?.click();
    if (photo) setPhoto(null);
    if (!wantsCamera) return setWantsCamera(true);
    const video = camera.videoRef.current;
    if (photo || camera.state !== "live" || !video) return;
    vibrate(20);
    lookAt(await toPhoto(visibleFrame(video, size)));
  };
  const shutter = isBlind
    ? "Prendre une photo"
    : photo
      ? "Autre photo"
      : wantsCamera
        ? "Prendre la photo"
        : "Ouvrir la caméra";

  const send = (event: FormEvent) => {
    event.preventDefault();
    const typed = readTyped(text);
    if (!typed) return;
    if ("code" in typed) {
      setText("");
      findProduct(typed.code);
    } else hear(typed.meal);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !layered) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const count = foods.length;
  // L'IA se dit sûre à 100 % d'un poids estimé sur une image : ce chiffre-là ne se montre pas.
  const isDoubtful = confidence !== null && confidence < DOUBTFUL;
  const seen = `${count} aliment${count > 1 ? "s" : ""}`;
  const hasField = isTyping || (count === 0 && !unknownCode);
  const free = {
    top: size.top + 12,
    bottom: size.height - BUTTONS_HEIGHT - 12,
  };

  return (
    <>
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Noter un repas"
          className="fixed inset-0 z-40 bg-[#09080e] animate-in fade-in duration-200"
          // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
          onClick={(event) => event.stopPropagation()}
        >
          <div className="relative mx-auto flex h-full w-full max-w-[430px] flex-col overflow-hidden">
            <div ref={stageRef} className="relative min-h-0 flex-1">
              <Stage
                size={size}
                free={free}
                videoRef={camera.videoRef}
                filming={filming}
                photo={photo}
                foods={foods}
                looking={busy === "photo"}
                pulse={pulse}
                onOpen={setEditing}
              >
                {(dictation.listening || busy === "text") && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/65 px-9 pb-16 text-center">
                    <span aria-hidden className="flex h-12 items-center gap-1">
                      {[14, 28, 44, 22, 38, 16, 30].map((height, i) => (
                        <motion.span
                          key={i}
                          animate={
                            dictation.listening ? { scaleY: [0.4, 1, 0.5] } : { scaleY: 0.35 }
                          }
                          transition={{
                            duration: 0.7,
                            repeat: dictation.listening ? Infinity : 0,
                            repeatType: "mirror",
                            delay: i * 0.09,
                          }}
                          className="w-[5px] rounded-full bg-primary-bright"
                          style={{ height }}
                        />
                      ))}
                    </span>
                    <p
                      aria-live="polite"
                      className="font-card text-[30px] font-extrabold leading-[1.1]"
                    >
                      {dictation.text || text || "Dis ce que tu manges"}
                    </p>
                    {!dictation.text && dictation.listening && (
                      <p className="text-[14px] text-[#d6d2c6]">
                        « 150 g de poulet, du riz et un yaourt »
                      </p>
                    )}
                  </div>
                )}
                <AnimatePresence>
                  {scanned && (
                    <motion.p
                      key={scanned.id}
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ y: 90, scale: 0.5, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 380, damping: 22 }}
                      className="pointer-events-none absolute inset-x-10 top-[42%] mx-auto w-fit rounded-[18px] bg-[#0d0c12] px-4 py-2.5 text-center ring-1 ring-primary-glow/60"
                    >
                      <b className="block text-[16px] leading-tight">
                        {capitalizeFood(scanned.label)}
                      </b>
                      <span className="text-[14px] text-primary-glow">
                        {scanned.grams != null && `${weight(scanned.grams)} · `}
                        {kcal(foodMacros(scanned).calories)}
                      </span>
                    </motion.p>
                  )}
                </AnimatePresence>
              </Stage>
              <header
                ref={headerRef}
                className="absolute inset-x-4 flex h-11 items-center justify-between"
                style={
                  {
                    top: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
                  } as CSSProperties
                }
              >
                <button type="button" aria-label="Fermer" onClick={onClose} className={GLASS}>
                  <X aria-hidden className="h-5 w-5" />
                </button>
                <div className="absolute left-1/2 flex h-11 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/45 px-5 focus-within:ring-2 focus-within:ring-primary-bright">
                  <h1 className="font-card text-[24px] font-extrabold leading-none">
                    {MEAL_LABELS[meal]}
                  </h1>
                  <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={3} />
                  <MealSelect
                    value={meal}
                    onChange={(slug) => {
                      chosenMeal.current = slug;
                      setMeal(slug);
                    }}
                    label={null}
                    ariaLabel="Repas"
                    className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                  />
                </div>
                <div className="flex gap-2">
                  {camera.lamp != null && !photo && (
                    <button
                      type="button"
                      aria-label="Lampe"
                      aria-pressed={camera.lamp}
                      onClick={() => void camera.toggleLamp()}
                      className={cn(GLASS, camera.lamp && "bg-primary-glow text-[#191204]")}
                    >
                      <Zap aria-hidden className="h-5 w-5" />
                    </button>
                  )}
                  {count > 0 && (
                    <button
                      type="button"
                      aria-label="Garder ce repas dans une boîte"
                      onClick={() => setSaving(true)}
                      className={GLASS}
                    >
                      <Bookmark aria-hidden className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </header>
            </div>

            <section
              aria-label="Ce que j'ai reconnu"
              className="relative -mt-[30px] shrink-0 rounded-t-[30px] border-t border-white/15 bg-[#121118]"
              style={{
                paddingBottom:
                  "calc(max(1rem, env(safe-area-inset-bottom) + 0.375rem) + var(--keyboard-inset, 0px))",
              }}
            >
              <div className="absolute inset-x-0 -top-[52px] flex items-center justify-center gap-[46px]">
                <SideButton
                  label="Galerie"
                  disabled={!!busy}
                  onClick={() => galleryRef.current?.click()}
                >
                  <Images aria-hidden className="h-5 w-5" />
                </SideButton>
                <button
                  type="button"
                  aria-label={shutter}
                  disabled={!!busy || dictation.listening}
                  onClick={() => void shoot()}
                  className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-[#121118] ring-[3px] ring-white transition-transform active:scale-90 disabled:opacity-60"
                >
                  <span className="flex h-[66px] w-[66px] items-center justify-center rounded-full bg-primary-bright text-[#191204]">
                    {busy === "photo" ? (
                      <Loader2 aria-hidden className="h-7 w-7 animate-spin" />
                    ) : (
                      <Camera aria-hidden className="h-7 w-7" strokeWidth={2.3} />
                    )}
                  </span>
                </button>
                <SideButton
                  label={dictation.listening ? "Arrêter la dictée" : "Dicter"}
                  disabled={!!busy}
                  pressed={dictation.listening}
                  onClick={dictation.listening ? dictation.stop : dictation.start}
                >
                  <Mic aria-hidden className="h-5 w-5" />
                </SideButton>
              </div>

              <div className="px-5 pt-[42px]">
                {failure ? (
                  <div role="alert" className="flex items-center justify-between gap-3">
                    <p className="text-[13.5px] leading-snug text-warning">{failure.message}</p>
                    {failure.retry && (
                      <button
                        type="button"
                        onClick={failure.retry}
                        className={`${SOFT_BUTTON} shrink-0`}
                      >
                        Réessayer
                      </button>
                    )}
                  </div>
                ) : (
                  <p
                    aria-live="polite"
                    className="text-center text-[13px] leading-[18px] text-[#c3c3cf]"
                  >
                    {busy ? (
                      WAITING[busy]
                    ) : dictation.listening ? (
                      "Parle normalement. Un silence, et je note."
                    ) : unknownCode ? (
                      <>
                        <b className="text-foreground">Produit inconnu.</b> Cadre son tableau des
                        valeurs et prends-le en photo, je le lis.
                      </>
                    ) : count > 0 ? (
                      isDoubtful ? (
                        `${seen}, mais je ne suis pas sûr de moi. Vérifie.`
                      ) : photo ? (
                        `${seen}, pesé${count > 1 ? "s" : ""} à l'œil. Touche pour corriger.`
                      ) : (
                        `${seen}. Touche un poids pour le corriger.`
                      )
                    ) : isBlind ? (
                      "La caméra est fermée à l'app : le bouton ouvre celle de ton téléphone."
                    ) : (
                      <>
                        Un plat, un code-barres ou une étiquette :{" "}
                        <b className="text-foreground">il reconnaît seul</b>
                      </>
                    )}
                  </p>
                )}
              </div>

              {unknownCode && (
                <div className="flex gap-2 px-5 pt-3">
                  <button
                    type="button"
                    onClick={() => setUnknownCode(null)}
                    className={`${SOFT_BUTTON} flex-1`}
                  >
                    Laisser tomber
                  </button>
                  <button
                    type="button"
                    onClick={() => setProduct({ label: null })}
                    className={`${SOFT_BUTTON} flex-1`}
                  >
                    Remplir à la main
                  </button>
                </div>
              )}
              {hasField && (
                <form onSubmit={send} className="px-4 pt-3">
                  <div className="flex h-12 items-center rounded-2xl border border-white/10 bg-white/[0.05] pl-3.5 pr-1 focus-within:border-primary-bright/70">
                    <input
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      disabled={!!busy}
                      maxLength={300}
                      enterKeyHint="send"
                      autoComplete="off"
                      aria-label="Précise ton plat, ou écris ton repas"
                      placeholder="Précise ton plat, ou écris ton repas"
                      className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8f8f9e]"
                    />
                    <button
                      type="submit"
                      aria-label="Envoyer"
                      disabled={!!busy || !readTyped(text)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-bright text-[#191204] transition-opacity active:scale-95 disabled:opacity-25"
                    >
                      <ArrowUp aria-hidden className="h-5 w-5" strokeWidth={2.6} />
                    </button>
                  </div>
                </form>
              )}
              {count > 0 && (
                <div className="pt-3">
                  <MealTray
                    foods={foods}
                    keyOf={(food) => food.id}
                    left={left}
                    action="Noter"
                    actionLabel={`Noter : ${MEAL_LABELS[meal]}`}
                    pending={pending}
                    onEdit={setEditing}
                    onNote={() => onNote(meal, foods.map(fridgeEntry))}
                  />
                </div>
              )}
            </section>
          </div>
          {[shotRef, galleryRef].map((ref, i) => (
            <input
              key={i}
              ref={ref}
              type="file"
              accept="image/*"
              // Le premier ouvre l'appareil photo de l'iPhone, quand la caméra lui est refusée ici.
              capture={i === 0 ? "environment" : undefined}
              aria-hidden
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) lookAt(file);
              }}
            />
          ))}
        </div>
      </Portal>

      {editing && (
        <SeenFoodSheet
          key={editing.id}
          food={editing}
          onClose={() => setEditing(null)}
          onDone={(food) => {
            setFoods((all) => all.map((f) => (f.id === food.id ? food : f)));
            setEditing(null);
          }}
          onRemove={() => {
            setFoods((all) => all.filter((f) => f.id !== editing.id));
            setEditing(null);
          }}
        />
      )}
      {product && (
        <ProductSheet
          code={unknownCode}
          label={product.label}
          onClose={() => setProduct(null)}
          onDone={(food) => {
            add([food]);
            setProduct(null);
            setUnknownCode(null);
          }}
        />
      )}
      {saving && (
        <SaveDishSheet
          savedId={null}
          initialName={null}
          initialMeal={meal}
          foods={foods}
          onClose={() => setSaving(false)}
          onSaved={() => setSaving(false)}
        />
      )}
    </>
  );
}

function SideButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-[52px] w-[52px] items-center justify-center rounded-full ring-1 ring-white/20 active:scale-90 disabled:opacity-60",
        pressed ? "bg-primary-glow text-[#191204]" : "bg-[#24232c]",
      )}
    >
      {children}
    </button>
  );
}
