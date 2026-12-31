import { useEffect, useState } from "react";
import { Form, Link, NavLink, Outlet, useLocation } from "react-router";
import { BarChart3, CalendarDays, ClipboardList, ExternalLink, LayoutDashboard, LogOut, Map, Menu, MessageSquareQuote, Users, X } from "lucide-react";
import { ThemeToggle } from "~/components/theme-toggle";
import { cn } from "~/lib/format";
import { useUser } from "~/lib/use-user";
import { requireAdmin } from "~/server/auth.server";
import { pendingCount } from "~/server/bookings.server";
import type { Route } from "./+types/layout";

/** Guards every /admin page and action. It runs before all of them, so a new page is protected by default. */
export const middleware: Route.MiddlewareFunction[] = [({ context }) => void requireAdmin(context)];

export const loader = async () => ({ pending: await pendingCount() });
export const meta = () => [{ title: "Admin | TravelSphere" }, { name: "robots", content: "noindex" }];

const NAV = [
    { to: "/admin", label: "Dashboard", Icon: LayoutDashboard },
    { to: "/admin/bookings", label: "Bookings", Icon: ClipboardList },
    { to: "/admin/departures", label: "Departures", Icon: CalendarDays },
    { to: "/admin/trips", label: "Trips", Icon: Map },
    { to: "/admin/people", label: "People", Icon: Users },
    { to: "/admin/reviews", label: "Reviews", Icon: MessageSquareQuote },
    { to: "/admin/analytics", label: "Analytics", Icon: BarChart3 },
];

export default function AdminLayout({ loaderData: { pending } }: Route.ComponentProps) {
    const user = useUser();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    useEffect(() => setOpen(false), [pathname]);
    const row = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 font-medium text-night-ink-2 hover:bg-night-2 hover:text-night-ink";
    const badge = pending > 0 && <span className="rounded-full bg-marigold px-2 text-xs leading-5 font-bold text-night" aria-label={`${pending} waiting`}>{pending}</span>;

    return (
        <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
            <aside className="no-print on-night sticky top-0 z-30 bg-night text-night-ink lg:flex lg:h-dvh lg:flex-col">
                <div className="flex h-16 items-center gap-2 px-4">
                    <Link to="/admin" className="flex items-center gap-2 font-display text-xl font-semibold"><img src="/assets/icons/logo.svg" alt="" className="size-7" /> TravelSphere</Link>
                    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu" className="ml-auto flex items-center gap-2 p-2 lg:hidden">{badge}{open ? <X /> : <Menu />}</button>
                </div>
                <div className={cn("flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4 max-lg:max-h-[calc(100dvh-4rem)] lg:flex", open ? "flex" : "hidden")}>
                    <nav aria-label="Admin" className="flex flex-col gap-1">
                        {NAV.map(({ to, label, Icon }) => (
                            <NavLink key={to} to={to} end={to === "/admin"} className={({ isActive }) => cn(row, isActive && "bg-night-2 text-night-ink")}>
                                <Icon size={19} aria-hidden /> <span className="flex-1">{label}</span> {label === "Bookings" && badge}
                            </NavLink>
                        ))}
                    </nav>
                    <div className="mt-auto flex flex-col gap-1 border-t border-night-line pt-3">
                        <Link to="/" className={row}><ExternalLink size={19} aria-hidden /> View website</Link>
                        <Form method="post" action="/logout"><button className={row}><LogOut size={19} aria-hidden /> Sign out</button></Form>
                        <div className="flex items-center gap-2 px-3 pt-2 text-sm">
                            <Link to="/account/profile" className="min-w-0 flex-1 hover:underline"><strong className="block truncate">{user?.name}</strong><span className="block truncate text-night-ink-2">{user?.email}</span></Link>
                            <ThemeToggle className="text-night-ink-2 hover:bg-night-2 hover:text-night-ink" />
                        </div>
                    </div>
                </div>
            </aside>
            <main className="min-w-0 p-4 pb-16 sm:p-7"><div className="mx-auto flex max-w-7xl flex-col gap-6"><Outlet /></div></main>
        </div>
    );
}
