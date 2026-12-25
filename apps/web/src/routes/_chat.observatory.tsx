import { createFileRoute } from "@tanstack/react-router";

import { ObservatoryPage } from "../components/observatory/ObservatoryPage";

export const Route = createFileRoute("/_chat/observatory")({
  component: ObservatoryPage,
});
