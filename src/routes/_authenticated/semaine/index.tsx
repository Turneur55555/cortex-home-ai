import { createFileRoute, redirect } from "@tanstack/react-router";

/** L'ancienne liste des semaines : les Chroniques les montrent toutes. */
export const Route = createFileRoute("/_authenticated/semaine/")({
  beforeLoad: () => {
    throw redirect({ to: "/chroniques", replace: true });
  },
});
