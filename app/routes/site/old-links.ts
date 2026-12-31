import { redirect } from "react-router";
import type { Route } from "./+types/old-links";

export const loader = ({ params }: Route.LoaderArgs) => redirect(params.slug ? `/trips/${params.slug}` : "/trips", 301);
