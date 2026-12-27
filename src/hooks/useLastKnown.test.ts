// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetLastKnown, writeLastKnown } from "@/lib/lastKnown";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const auth = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth }));

import { useLastKnown } from "./useLastKnown";

let root: Root;
let answer: (value: string) => void;
let seen: { data?: string; isLoading: boolean };
function Probe() {
  const { data, isLoading } = useQuery({
    ...useLastKnown<string>("nom"),
    queryKey: ["nom"],
    queryFn: () => new Promise<string>((resolve) => (answer = resolve)),
  });
  seen = { data, isLoading };
  return null;
}
const mount = () => {
  root = createRoot(document.createElement("div"));
  return act(async () =>
    root.render(
      createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Probe)),
    ),
  );
};

beforeEach(() => {
  localStorage.clear();
  auth.user = { id: "u1" };
});
afterEach(() => act(() => root.unmount()));

describe("useLastKnown", () => {
  it("la dernière réponse s'affiche d'emblée, puis le serveur la remplace", async () => {
    writeLastKnown("u1", "nom", "Alex");
    await mount();
    expect(seen).toEqual({ data: "Alex", isLoading: false });
    await act(async () => {
      answer("Alexis");
      await vi.waitFor(() => expect(seen.data).toBe("Alexis"));
    });
  });

  it("rien de connu, ou connu d'un autre compte : l'écran attend", async () => {
    writeLastKnown("u2", "nom", "Camille");
    await mount();
    expect(seen).toEqual({ data: undefined, isLoading: true });
  });

  it("la déconnexion efface tout ce qui était retenu", async () => {
    writeLastKnown("u1", "nom", "Alex");
    forgetLastKnown("u1");
    await mount();
    expect(seen.isLoading).toBe(true);
  });
});
