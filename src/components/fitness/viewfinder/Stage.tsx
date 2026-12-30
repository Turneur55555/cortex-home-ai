import type { ReactNode, RefObject } from "react";
import { motion } from "framer-motion";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { kcal } from "@/components/fitness/fridge/FridgeShelves";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros } from "@/lib/nutrition/fridge";
import {
  MAX_ON_PLATE,
  TAG,
  placePhoto,
  placeTags,
  platePlaces,
  spotIn,
  type Box,
  type SeenFood,
} from "@/lib/nutrition/viewfinder";
import { cn } from "@/lib/utils";

const TABLE =
  "repeating-linear-gradient(94deg,#0000 0 23px,#00000030 23px 24.5px,#ffffff08 24.5px 26px,#0000 26px 61px),radial-gradient(90% 60% at 40% 22%,#6b4c31 0,#4a3220 38%,#24170f 78%,#130c08)";
const PLATE =
  "radial-gradient(circle closest-side at 50% 50%,#fdfcf9 0 71%,#dad3c5 74%,#f6f3ec 78% 91%,#cfc8ba 100%)";
/** De quoi ne pas poser des aliments au cordeau. */
const TILTS = [-10, 14, 0, 8, -6, 10, 4, -12];

export interface Photo {
  url: string;
  width: number;
  height: number;
}

/** L'assiette dessinée : ce qu'on dicte ou qu'on scanne vient s'y poser. */
function Plate({ foods, box }: { foods: readonly SeenFood[]; box: Box }) {
  const places = platePlaces(foods.length);
  return (
    <div aria-hidden className="absolute inset-0" style={{ background: TABLE }}>
      <div
        className="absolute rounded-full"
        style={{
          ...box,
          background: PLATE,
          boxShadow: "0 26px 46px -8px #000000b8, 0 4px 10px #00000070",
        }}
      />
      {foods.slice(0, MAX_ON_PLATE).map((food, i) => {
        const size = places[i].size * box.width;
        return (
          <motion.span
            key={food.id}
            initial={{ y: -70, opacity: 0, scale: 0.7 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 18, delay: i * 0.06 }}
            className="absolute drop-shadow-[0_9px_7px_#0007]"
            style={{
              left: box.left + places[i].x * box.width - size / 2,
              top: box.top + places[i].y * box.height - size / 2,
              rotate: TILTS[i],
            }}
          >
            <FoodItem drawing={food.family} size={size} />
          </motion.span>
        );
      })}
    </div>
  );
}

function Corners({ pulse }: { pulse: number }) {
  const corner = "absolute h-8 w-8 border-primary-glow";
  return (
    <motion.div
      key={pulse}
      aria-hidden
      initial={pulse > 0 ? { scale: 0.82 } : false}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 12 }}
      className="absolute inset-0"
    >
      <span
        className={cn(corner, "left-0 top-0 rounded-tl-[14px] border-l-[3.5px] border-t-[3.5px]")}
      />
      <span
        className={cn(corner, "right-0 top-0 rounded-tr-[14px] border-r-[3.5px] border-t-[3.5px]")}
      />
      <span
        className={cn(
          corner,
          "bottom-0 left-0 rounded-bl-[14px] border-b-[3.5px] border-l-[3.5px]",
        )}
      />
      <span
        className={cn(
          corner,
          "bottom-0 right-0 rounded-br-[14px] border-b-[3.5px] border-r-[3.5px]",
        )}
      />
    </motion.div>
  );
}

/**
 * Ce qu'on regarde : la caméra, la photo prise, ou l'assiette dessinée. Chaque aliment reconnu y porte son
 * étiquette, reliée à l'endroit où il est.
 */
export function Stage({
  size,
  free,
  videoRef,
  filming,
  photo,
  foods,
  looking,
  pulse,
  onOpen,
  children,
}: {
  size: { width: number; height: number };
  /** La hauteur laissée libre par les boutons du haut et du bas. */
  free: { top: number; bottom: number };
  videoRef: RefObject<HTMLVideoElement | null>;
  /** La caméra est allumée, ou s'allume. */
  filming: boolean;
  photo: Photo | null;
  foods: readonly SeenFood[];
  /** L'IA cherche : un rayon balaie l'image. */
  looking: boolean;
  /** Change à chaque code-barres lu : le cadre se resserre. */
  pulse: number;
  onOpen: (food: SeenFood) => void;
  children?: ReactNode;
}) {
  const drawn = !photo && !filming;
  const room = Math.max(0, free.bottom - free.top);
  const side = Math.min(size.width - 82, room - 8);
  const plate: Box = {
    width: side,
    height: side,
    left: (size.width - side) / 2,
    top: free.top + (room - side) / 2,
  };
  const picture = photo && placePhoto(photo, size);

  const byWeight = [...foods].sort(
    (a, b) => (foodMacros(b).calories ?? 0) - (foodMacros(a).calories ?? 0),
  );
  const places = platePlaces(byWeight.length);
  const spots = drawn
    ? byWeight.slice(0, MAX_ON_PLATE).map((food, i) => ({
        id: food.id,
        x: plate.left + places[i].x * plate.width,
        y: plate.top + places[i].y * plate.height,
      }))
    : byWeight.flatMap((food) =>
        picture && food.spot ? [{ id: food.id, ...spotIn(food.spot, picture) }] : [],
      );
  const tags = size.width > 0 && !looking ? placeTags(spots, size.width, free) : [];

  return (
    <>
      <div className="absolute inset-0 overflow-hidden bg-[#09080e]">
        <video
          ref={videoRef}
          muted
          playsInline
          aria-hidden
          className={cn("absolute inset-0 h-full w-full object-cover", !filming && "invisible")}
        />
        {drawn && size.width > 0 && <Plate foods={byWeight} box={plate} />}
        {photo && (
          <>
            <img
              src={photo.url}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-2xl"
            />
            {picture && (
              <img src={photo.url} alt="Ta photo" className="absolute max-w-none" style={picture} />
            )}
          </>
        )}
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ boxShadow: "inset 0 0 120px 26px #000000a0" }}
        />
        {looking && (
          <motion.div
            aria-hidden
            initial={{ top: "14%" }}
            animate={{ top: ["14%", "80%", "14%"] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-x-0 h-[3px] bg-primary-glow shadow-[0_0_26px_8px_#fde04780]"
          />
        )}
      </div>
      <div
        className="pointer-events-none absolute inset-x-[26px]"
        style={{ top: free.top, height: room }}
      >
        <Corners pulse={pulse} />
      </div>

      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" fill="none">
        {tags.map(({ id, line }, i) => (
          <motion.g
            key={id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.12 + i * 0.07 }}
          >
            <path
              d={`M${line.x1} ${line.y1}L${line.x2} ${line.y2}`}
              stroke="var(--primary-glow)"
              strokeWidth="1.6"
            />
            <circle
              cx={line.x2}
              cy={line.y2}
              r="4.5"
              fill="var(--primary-glow)"
              stroke="#1a1405"
              strokeWidth="2"
            />
          </motion.g>
        ))}
      </svg>
      {tags.map(({ id, side: edge, top }, i) => {
        const food = foods.find((f) => f.id === id);
        if (!food) return null;
        const name = capitalizeFood(food.label);
        const calories = kcal(foodMacros(food).calories);
        return (
          <motion.button
            key={id}
            type="button"
            onClick={() => onOpen(food)}
            aria-label={`Corriger : ${name}, ${calories}`}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 22, delay: i * 0.07 }}
            className="absolute max-w-[136px] rounded-[13px] bg-[#0d0c12] px-2.5 text-left leading-tight ring-1 ring-white/15 active:scale-95"
            style={{ top, height: TAG.height, [edge]: TAG.side }}
          >
            <span className="block truncate text-[13px] font-bold">{name}</span>
            <span className="block text-[12px] text-primary-glow">{calories}</span>
          </motion.button>
        );
      })}
      {children}
    </>
  );
}
