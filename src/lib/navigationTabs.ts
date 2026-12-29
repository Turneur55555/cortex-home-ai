/**
 * Les quatre onglets de la barre du bas, et les écrans qui appartiennent à chacun.
 *
 * Logique PURE (zéro React). « Corps » porte ce qui s'ouvre depuis lui : les analyses, les réglages et
 * ce qu'ils contiennent. « Séances » porte deux étages — Arène (`/seances`) et Chroniques
 * (`/chroniques`) — et Progrès, qui s'ouvre des Chroniques. L'onglet reste actif sur tous, sans quoi il
 * s'éteindrait en pleine lecture.
 */

export type TabRoute = "/" | "/seances" | "/nutrition" | "/corps";

const OWNED_ROUTES: Record<TabRoute, readonly string[]> = {
  "/": ["/"],
  "/seances": ["/seances", "/chroniques", "/progression"],
  "/nutrition": ["/nutrition"],
  "/corps": ["/corps", "/documents", "/reglages", "/livres"],
};

/** Vrai si `pathname` est `route` ou une sous-page de `route` (jamais un simple préfixe de texte). */
function isWithin(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function isTabActive(tab: TabRoute, pathname: string): boolean {
  // L'accueil n'est actif QUE sur « / » : tout chemin commence par « / ».
  if (tab === "/") return pathname === "/";
  return OWNED_ROUTES[tab].some((route) => isWithin(pathname, route));
}
