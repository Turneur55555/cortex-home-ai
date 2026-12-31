import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ShareSignature } from "@/components/share/ShareSignature";

/** Une image exportée fait 540×960 CSS — 1080×1920 après `pixelRatio: 2`. */
export const EXPORT_WIDTH = 540;
export const EXPORT_HEIGHT = 960;
export const EXPORT_BACKGROUND = "#050505";
const EXPORT_SIZE = { width: EXPORT_WIDTH, height: EXPORT_HEIGHT };

interface ShareFrameProps {
  children: ReactNode;
}

/** L'image elle-même. Le pied de carte signé est ajouté ici : une carte n'a pas à penser à se signer. */
function ShareFrame({ frameRef, children }: ShareFrameProps & { frameRef?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={frameRef}
      className="flex h-full w-full flex-col items-center justify-center px-8"
      style={{ background: "linear-gradient(180deg, #0a0908 0%, #050505 100%)" }}
    >
      {children}
      <ShareSignature />
    </div>
  );
}

/**
 * G28 — LE NŒUD D'EXPORT 9:16, UNE SEULE FOIS.
 *
 * Rendu hors écran et capturé SEUL (`lib/share/shareImage.ts`) : jamais une capture de l'écran.
 */
export function ShareExportFrame({
  exportRef,
  children,
}: ShareFrameProps & { exportRef: Ref<HTMLDivElement> }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed left-[-10000px] top-0"
      style={EXPORT_SIZE}
    >
      <ShareFrame frameRef={exportRef}>{children}</ShareFrame>
    </div>
  );
}

/** L'image telle qu'elle partira, à la largeur dont l'écran dispose. */
export function SharePreview({ children }: ShareFrameProps) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const fit = () => setScale((box.current?.clientWidth ?? 0) / EXPORT_WIDTH);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden rounded-[26px] ring-1 ring-white/10"
      style={{ paddingTop: `${(EXPORT_HEIGHT / EXPORT_WIDTH) * 100}%` }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ ...EXPORT_SIZE, transform: `scale(${scale})` }}
      >
        <ShareFrame>{children}</ShareFrame>
      </div>
    </div>
  );
}
