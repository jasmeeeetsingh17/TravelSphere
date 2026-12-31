import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";

/** The signed-in person, or null. Available on every page. */
export const useUser = () => useRouteLoaderData<typeof loader>("root")?.user ?? null;
