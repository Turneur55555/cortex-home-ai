import { describe, expect, it, vi } from "vitest";
import {
  chroniquesSearchSchema,
  createChroniquesRouting,
  type ChroniquesRoutingDeps,
} from "./chroniquesRouting";

function make(over: Partial<ChroniquesRoutingDeps> = {}) {
  const setSearch = vi.fn<ChroniquesRoutingDeps["setSearch"]>();
  const goBack = vi.fn();
  const canGoBack = vi.fn(() => false);
  const routing = createChroniquesRouting({
    search: {},
    setSearch,
    canGoBack,
    goBack,
    ...over,
  });
  return { routing, setSearch, goBack, canGoBack };
}

describe("chroniquesSearchSchema — une valeur invalide est ignorée, jamais fatale", () => {
  it("accepte une semaine, la vue d'ensemble et un identifiant de séance", () => {
    const search = { semaine: "2026-09-21", vue: "tout", seance: "abc" };
    expect(chroniquesSearchSchema.parse(search)).toEqual(search);
  });

  it("vue inconnue, valeur vide ou non textuelle → ignorées", () => {
    expect(chroniquesSearchSchema.parse({ vue: "n-importe-quoi" }).vue).toBeUndefined();
    expect(chroniquesSearchSchema.parse({ semaine: "" }).semaine).toBeUndefined();
    expect(chroniquesSearchSchema.parse({ seance: "" }).seance).toBeUndefined();
    expect(chroniquesSearchSchema.parse({ seance: 42 }).seance).toBeUndefined();
  });

  it("les anciens modules passent encore : c'est la route qui les redirige", () => {
    for (const module of ["legendes", "forge", "progression"]) {
      expect(chroniquesSearchSchema.parse({ module }).module).toBe(module);
    }
  });

  it("aucun paramètre : tout est facultatif", () => {
    expect(chroniquesSearchSchema.parse({})).toEqual({});
  });
});

describe("createChroniquesRouting — l'état lu depuis l'URL", () => {
  it("la semaine et la séance sont celles de l'URL ; sans elles, rien n'est inventé", () => {
    expect(make().routing).toMatchObject({ week: undefined, sessionId: undefined, overall: false });
    expect(make({ search: { semaine: "2026-09-21", seance: "w-1" } }).routing).toMatchObject({
      week: "2026-09-21",
      sessionId: "w-1",
      overall: false,
    });
  });

  it("`vue=tout` : tout depuis le départ", () => {
    expect(make({ search: { vue: "tout" } }).routing.overall).toBe(true);
  });
});

describe("createChroniquesRouting — changer de semaine ou de période", () => {
  it("REMPLACE l'entrée d'historique : glisser sur vingt barres ne doit pas en empiler vingt", () => {
    const { routing, setSearch, goBack } = make({ search: { vue: "tout" } });
    routing.onWeekChange("2026-09-14");
    expect(setSearch).toHaveBeenCalledTimes(1);
    const [patch, options] = setSearch.mock.calls[0];
    // Égalité STRICTE : la route fusionne `{ ...previous, ...patch }` — sans la clé `vue` dans le
    // correctif, la vue d'ensemble survivrait au choix d'une semaine (`toHaveBeenCalledWith` ignore
    // les propriétés `undefined` et ne le verrait pas).
    expect(patch).toStrictEqual({ semaine: "2026-09-14", vue: undefined });
    expect(options).toEqual({ replace: true });
    expect(goBack).not.toHaveBeenCalled();
  });

  it("la vue d'ensemble garde la semaine choisie : on y revient d'un toucher", () => {
    const { routing, setSearch } = make({ search: { semaine: "2026-09-14" } });
    routing.onOverallChange(true);
    routing.onOverallChange(false);
    expect(setSearch.mock.calls.map(([patch]) => patch)).toStrictEqual([
      { vue: "tout" },
      { vue: undefined },
    ]);
    expect(setSearch.mock.calls.every(([, options]) => options.replace)).toBe(true);
  });
});

describe("createChroniquesRouting — ouvrir une séance", () => {
  it("push : une entrée d'historique de plus (le retour arrière la referme)", () => {
    const { routing, setSearch } = make();
    routing.onSessionOpen("w-1", "push");
    expect(setSearch).toHaveBeenCalledWith({ seance: "w-1" }, { replace: false });
  });

  it("replace : précédente / suivante ne s'empilent pas", () => {
    const { routing, setSearch } = make({ search: { seance: "w-1" } });
    routing.onSessionOpen("w-2", "replace");
    expect(setSearch).toHaveBeenCalledWith({ seance: "w-2" }, { replace: true });
  });
});

describe("createChroniquesRouting — refermer une séance", () => {
  it("atteinte depuis les Chroniques : le retour arrière la referme (rien n'est écrit dans l'URL)", () => {
    const { routing, setSearch, goBack } = make({
      search: { seance: "w-1" },
      canGoBack: () => true,
    });
    routing.onSessionClose();
    expect(goBack).toHaveBeenCalledTimes(1);
    expect(setSearch).not.toHaveBeenCalled();
  });

  it("atteinte directement (lien, rechargement) : on REMPLACE l'URL — jamais de sortie de l'application", () => {
    const { routing, setSearch, goBack } = make({
      search: { seance: "w-1" },
      canGoBack: () => false,
    });
    routing.onSessionClose();
    expect(goBack).not.toHaveBeenCalled();
    expect(setSearch.mock.calls[0][0]).toStrictEqual({ seance: undefined });
    expect(setSearch.mock.calls[0][1]).toEqual({ replace: true });
  });

  it("identifiant devenu introuvable : toujours le remplacement, même s'il y a un historique", () => {
    const { routing, setSearch, goBack } = make({
      search: { seance: "inconnu" },
      canGoBack: () => true,
    });
    routing.onSessionClose({ replace: true });
    expect(goBack).not.toHaveBeenCalled();
    expect(setSearch).toHaveBeenCalledWith({ seance: undefined }, { replace: true });
  });

  it("`replace: false` explicite se comporte comme l'absence d'option", () => {
    const { routing, goBack } = make({ search: { seance: "w-1" }, canGoBack: () => true });
    routing.onSessionClose({ replace: false });
    expect(goBack).toHaveBeenCalledTimes(1);
  });
});
