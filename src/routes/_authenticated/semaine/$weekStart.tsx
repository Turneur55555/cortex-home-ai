import { createFileRoute, redirect } from "@tanstack/react-router";

/** L'ancienne page d'une semaine : elle est dans les Chroniques. */
export const Route = createFileRoute("/_authenticated/semaine/$weekStart")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/chroniques", search: { semaine: params.weekStart }, replace: true });
  },
});
