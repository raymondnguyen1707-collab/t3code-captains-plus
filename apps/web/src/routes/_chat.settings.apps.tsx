import { createFileRoute } from "@tanstack/react-router";
import { AppsSettingsPanel } from "../components/settings/AppsSettingsPanel";

export const Route = createFileRoute("/_chat/settings/apps")({ component: AppsSettingsPanel });
