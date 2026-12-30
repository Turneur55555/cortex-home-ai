/**
 * Les écrans courts (À noter, Nutrition, Corps, Progrès) partagent ces formes. Le fond est opaque,
 * pour rester lisible sur le halo de la page.
 */
export const CARD_SURFACE = "rounded-3xl border border-white/[0.09] bg-[#121118]";
export const PLAIN_CARD = `${CARD_SURFACE} p-4`;
/** Posé sur une carte : la ligne d'un aliment, un menu. Un cran plus clair, opaque lui aussi. */
export const RAISED_SURFACE = "bg-[#1b1a23]";
export const NOTE_CARD =
  "rounded-3xl border border-primary-glow/40 bg-[color-mix(in_oklab,var(--primary)_9%,#0b0a10)] p-4";
export const KICKER = "text-[10.5px] font-bold uppercase tracking-[0.16em] text-primary-bright";
export const SOFT_TEXT = "text-[13px] leading-snug text-[#c3c3cf]";

const BUTTON =
  "inline-flex min-h-[44px] items-center justify-center rounded-2xl px-3.5 text-[13.5px] font-bold active:scale-[0.98] disabled:opacity-60";
export const MAIN_BUTTON = `${BUTTON} bg-[linear-gradient(100deg,var(--primary),var(--primary-glow))] text-[#191204]`;
export const SOFT_BUTTON = `${BUTTON} bg-white/[0.09] text-foreground`;

/** Un choix dans une feuille du bas : pris, ou pas. */
export const CHOICE_ON = "bg-primary-glow text-[#191204]";
export const CHOICE_OFF = "bg-white/[0.07] text-foreground";
