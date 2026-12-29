// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Book, SagaStep } from "@/lib/books/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  rows: [] as unknown[],
  online: [] as unknown[],
  mark: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/hooks/useBooks", () => ({
  useBooks: () => ({ data: h.rows, isLoading: false }),
  useMarkSteps: () => ({ mutate: h.mark, isPending: false }),
  useDeleteBooks: () => ({ mutate: h.remove, isPending: false }),
}));
vi.mock("@/hooks/useSagaSearch", () => ({
  useSagaSteps: () => ({ data: h.online, isFetching: false }),
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-29" }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => (
    <a href={to} aria-label={(props as { "aria-label"?: string })["aria-label"]}>
      {children}
    </a>
  ),
}));

import { SagasPage } from "./SagasPage";

const row = (over: Partial<Book>) => ({
  id: "r1",
  kind: "book",
  title: "Cradle, tome 1",
  author: "Will Wight",
  status: "read",
  rating: 5,
  pages: 300,
  series: "Cradle",
  volume: 1,
  saga_ref: null,
  external_id: null,
  published_year: 2020,
  cover_url: null,
  coverSrc: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});
const step = (volume: number): SagaStep => ({
  externalId: `s${volume}`,
  title: `Cradle, tome ${volume}`,
  volume,
  author: null,
  released: "2020",
  length: 300,
  isbn: null,
  coverUrl: null,
});

let container: HTMLDivElement;
let root: Root;
const onChoose = vi.fn();
const show = (chosen?: string) =>
  act(() => root.render(<SagasPage chosen={chosen} onChoose={onChoose} />));
const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.includes(text) || b.getAttribute("aria-label") === text,
  );
const click = async (text: string) => {
  const target = button(text);
  if (!target) throw new Error(`« ${text} » introuvable`);
  await act(async () => target.click());
};

beforeEach(() => {
  vi.clearAllMocks();
  h.rows = [row({})];
  h.online = [1, 2, 3, 4].map(step);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

it("le gros bouton commence la suite, puis la finit", async () => {
  show();
  await click("Commencer le tome 2");
  expect(h.mark.mock.calls[0][0]).toMatchObject({
    updates: [],
    creates: [{ series: "Cradle", volume: 2, status: "reading", started_on: "2026-12-29" }],
  });

  h.rows = [row({}), row({ id: "r2", volume: 2, status: "reading", rating: null })];
  show();
  await click("J'ai fini le tome 2");
  expect(h.mark.mock.calls[1][0]).toMatchObject({
    updates: [{ id: "r2", patch: { status: "read", finished_on: "2026-12-29" } }],
    creates: [],
  });
});

it("« tout fini jusqu'ici » coche d'un coup les tomes d'avant, sans inventer de date", async () => {
  show();
  await click("Tome 4");
  await click("J'ai tout fini jusqu'ici");
  const [{ creates, updates }] = h.mark.mock.calls[0];
  expect(updates).toEqual([]);
  expect(creates.map((c: Book) => [c.volume, c.status, c.finished_on])).toEqual([
    [2, "read", null],
    [3, "read", null],
    [4, "read", null],
  ]);
});

it("plusieurs sagas : l'adresse choisit ; retirer efface seulement celle-là, après confirmation", async () => {
  h.rows = [row({}), row({ id: "f1", kind: "movie", series: "Dune", title: "Dune" })];
  h.online = [];
  show("movie-dune");
  expect(document.querySelector("section")?.getAttribute("aria-label")).toBe("Dune");
  await click("Cradle");
  expect(onChoose).toHaveBeenCalledWith("book-cradle");

  await click("Retirer cette saga");
  expect(h.remove).not.toHaveBeenCalled();
  const dialog = document.querySelector('[role="alertdialog"]')!;
  await act(async () => [...dialog.querySelectorAll("button")].at(-1)!.click());
  expect(h.remove.mock.calls[0][0]).toMatchObject([{ id: "f1" }]);
});

it("rien encore : une invitation, pas un écran vide", () => {
  h.rows = [];
  show();
  expect(document.body.textContent).toContain("Quelle saga suis-tu ?");
});
