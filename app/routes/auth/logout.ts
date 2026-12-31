import { redirect } from "react-router";
import { getUser, signOut } from "~/server/auth.server";
import type { Route } from "./+types/logout";

export const loader = () => redirect("/");
export const action = ({ context }: Route.ActionArgs) => signOut(getUser(context));
