import { describe, expect, it } from "vitest";
import { isTabActive, type TabRoute } from "./navigationTabs";

const TABS: TabRoute[] = ["/", "/seances", "/nutrition", "/corps"];
const activeTabs = (pathname: string) => TABS.filter((tab) => isTabActive(tab, pathname));

describe("isTabActive — quel onglet est allumé", () => {
  it("un seul onglet à la fois sur chaque écran d'onglet", () => {
    expect(activeTabs("/")).toEqual(["/"]);
    expect(activeTabs("/seances")).toEqual(["/seances"]);
    expect(activeTabs("/nutrition")).toEqual(["/nutrition"]);
    expect(activeTabs("/corps")).toEqual(["/corps"]);
  });

  it("Séances reste allumé sur ses deux étages et sur Progrès", () => {
    for (const path of ["/seances", "/chroniques", "/chroniques/quelque-chose", "/progression"]) {
      expect(activeTabs(path), path).toEqual(["/seances"]);
    }
  });

  it("jamais un simple préfixe de texte : « /seancesX » n'est pas « /seances »", () => {
    expect(activeTabs("/seances-archive")).toEqual([]);
    expect(activeTabs("/chroniques2")).toEqual([]);
    expect(activeTabs("/corpsX")).toEqual([]);
  });

  it("les sous-pages d'un onglet restent à lui", () => {
    expect(activeTabs("/nutrition/recettes")).toEqual(["/nutrition"]);
    expect(activeTabs("/corps/quelque-chose")).toEqual(["/corps"]);
  });

  it("tout ce qui s'ouvre depuis Corps lui appartient : l'onglet reste allumé", () => {
    for (const path of ["/documents", "/reglages", "/livres", "/livres/un-livre"]) {
      expect(activeTabs(path), path).toEqual(["/corps"]);
    }
  });

  it("un écran qui n'est dans aucun onglet n'en allume aucun", () => {
    expect(activeTabs("/rls-status")).toEqual([]);
  });

  it("l'accueil n'est allumé QUE sur « / »", () => {
    expect(isTabActive("/", "/seances")).toBe(false);
    expect(isTabActive("/", "/corps")).toBe(false);
  });
});
