import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "@/routes/__root";

// The player itself is rendered by the root layout (see __root.tsx) so that a
// navigation to another route - Settings - covers it instead of unmounting it.
// This route only gives the player its address; it renders nothing of its own.
function PlayerRoute() {
  return null;
}

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: PlayerRoute,
});
