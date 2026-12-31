import { Form, Link } from "react-router";
import { Plus, Search } from "lucide-react";
import { PageHead, Table, Tabs } from "~/components/admin";
import { SeatMeter } from "~/components/charts";
import { Button, ButtonLink, Tag } from "~/components/ui";
import { money, plural } from "~/lib/format";
import { adminTrips } from "~/server/trips.server";
import type { Route } from "./+types/trips";

const STATUSES = ["published", "draft", "archived"] as const;

export async function loader({ request }: Route.LoaderArgs) {
    const p = new URL(request.url).searchParams;
    const q = p.get("q")?.trim().slice(0, 80) || undefined;
    const status = STATUSES.find((s) => s === p.get("status"));
    return { trips: await adminTrips({ q, status }), q, status };
}

export const TripTag = ({ status }: { status: string }) => <Tag tone={status === "published" ? "good" : status === "draft" ? "warn" : "plain"}>{status[0].toUpperCase() + status.slice(1)}</Tag>;

export default function Trips({ loaderData: { trips, q, status } }: Route.ComponentProps) {
    const to = (s?: string) => `?${new URLSearchParams({ ...(q ? { q } : {}), ...(s ? { status: s } : {}) })}`;
    return (
        <>
            <PageHead title="Trips"><ButtonLink to="/admin/trips/new" size="sm"><Plus size={16} aria-hidden /> New trip</ButtonLink></PageHead>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs items={[{ to: to(), label: "All", active: !status }, ...STATUSES.map((s) => ({ to: to(s), label: s[0].toUpperCase() + s.slice(1), active: s === status }))]} />
                <Form role="search" className="flex w-full gap-2 sm:w-auto" key={q}>{status && <input type="hidden" name="status" value={status} />}<input name="q" type="search" defaultValue={q} aria-label="Search trips" placeholder="Title, city or state" className="input sm:w-64" /><Button type="submit" variant="outline" className="px-3.5" aria-label="Search"><Search size={18} /></Button></Form>
            </div>
            <Table head={["Trip", "Status", "Length", "Price", "Upcoming dates", "Seats sold"]} empty="No trips match.">
                {trips.map((t) => (
                    <tr key={t.id} className="relative hover:bg-sunken/50">
                        <td className="min-w-72"><div className="flex items-center gap-3"><img src={t.imageUrl} alt="" className="h-11 w-16 rounded-md object-cover" /><span><Link to={`/admin/trips/${t.id}`} className="font-semibold after:absolute after:inset-0 hover:text-brand">{t.title}</Link><span className="block text-sm text-ink-3">{t.city}, {t.state}{t.featured && " · Featured"}</span></span></div></td>
                        <td><TripTag status={t.status} /></td><td className="whitespace-nowrap">{plural(t.durationDays, "day")}</td><td className="tabular-nums">{money(t.pricePerPerson)}</td>
                        <td>{t.dates || <span className="text-warn">None</span>}</td><td>{t.dates > 0 && <SeatMeter booked={t.booked} capacity={t.seats} />}</td>
                    </tr>
                ))}
            </Table>
        </>
    );
}
