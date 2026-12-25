// ============================================================
// Thème de CORTEX — l'or, partout, fixe.
//
// Les couleurs de l'app vivent dans `styles.css` (`--primary`, `--surface`, `--shadow-glow`…) : un
// composant ordinaire n'utilise que ces tokens. Ce module sert aux écrans premium (carte joueur,
// fiche, fin de séance, images partagées) qui composent des halos, liserés et dégradés en style
// inline. Les mêmes teintes, une seule fois ; aucun composant ne réassemble ces chaînes à la main.
//
// Purement fonctionnel, zéro import React.
// ============================================================

interface AppTheme {
  /** Couleur dominante (= `--primary`). */
  primary: string;
  /** Accent clair (= `--primary-glow`). */
  secondary: string;
  /** Halo translucide (= `--primary-glow-soft`). */
  glow: string;
  text: string;
}

export const APP_THEME: AppTheme = {
  primary: "#ca8a04",
  secondary: "#fde047",
  glow: "rgba(250,204,21,0.65)",
  text: "#fffbeb",
};

/** Liseré intérieur teinté (anneau « premium »). */
export function ringInset(color: string, alphaHex = "30"): string {
  return `inset 0 0 0 1px ${color}${alphaHex}`;
}

/** Liseré EXTÉRIEUR — pour un cadre dont le contenu recouvrirait un liseré intérieur. */
export function ringOutset(color: string, alphaHex = "b3", width = 1.5): string {
  return `0 0 0 ${width}px ${color}${alphaHex}`;
}

/**
 * Ombre portée diffuse, teintée par le halo.
 *
 * Produit TOUJOURS les quatre longueurs de `box-shadow` : `0 y flou étalement`. Avec trois longueurs
 * seulement, un étalement négatif serait lu comme un flou négatif : la déclaration devient invalide
 * et le navigateur ignore TOUTE la propriété (bug corrigé le 02/11/2026). Le flou est borné à 0 pour
 * la même raison. Un halo doux s'écrit avec un flou (`0, 12, 0`), jamais avec un étalement sans flou.
 */
export function glowShadow(glow: string, y: number, blur: number, spread: number): string {
  return `0 ${y}px ${Math.max(0, blur)}px ${spread}px ${glow}`;
}

/** Combine liseré + halo — l'habillage de surface le plus fréquent (cartes, boutons). */
export function surfaceShadow(
  theme: Pick<AppTheme, "primary" | "glow">,
  opts: { ringAlpha?: string; y: number; blur: number; spread: number },
): string {
  const { ringAlpha = "30", y, blur, spread } = opts;
  return `${ringInset(theme.primary, ringAlpha)}, ${glowShadow(theme.glow, y, blur, spread)}`;
}

/** Lueur de texte, avec une seconde ombre optionnelle. */
export function textGlow(glow: string, blur: number, extra?: string): string {
  return extra ? `0 0 ${blur}px ${glow}, ${extra}` : `0 0 ${blur}px ${glow}`;
}

/** Finition métallique (texte gravé ou bordure de plaque) : dégradé vertical clair → teinte → sombre. */
export function metallicGradient(theme: Pick<AppTheme, "primary" | "secondary" | "text">): string {
  return `linear-gradient(180deg, ${theme.text} 0%, ${theme.secondary} 45%, ${theme.primary} 100%)`;
}

/** Bevel/relief haut de surface, teinté par le texte clair. */
export function relief(theme: AppTheme, alpha: number): string {
  return `inset 0 1px 0 ${theme.text}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}, inset 0 -12px 24px -16px rgba(0,0,0,0.5)`;
}
