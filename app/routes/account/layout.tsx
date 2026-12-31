import { NavLink, Outlet } from "react-router";
import { cn } from "~/lib/format";
import { requireUser } from "~/server/auth.server";
import type { Route } from "./+types/layout";

export const middleware: Route.MiddlewareFunction[] = [({ request, context }) => void requireUser(request, context)];
export const loader = () => null;

const TABS = [{ to: "/account", label: "My trips" }, { to: "/account/saved", label: "Saved" }, { to: "/account/profile", label: "Profile" }];

export default function AccountLayout() {
    return (
        <div className="wrapper max-w-6xl pt-8 pb-20">
            <nav aria-label="Your account" className="mb-8 flex gap-6 border-b border-line">
                {TABS.map((t) => (
                    <NavLink key={t.to} to={t.to} end className={({ isActive }) => cn("-mb-px border-b-2 pb-3 font-semibold", isActive ? "border-brand text-brand" : "border-transparent text-ink-2 hover:text-ink")}>{t.label}</NavLink>
                ))}
            </nav>
            <Outlet />
        </div>
    );
}
