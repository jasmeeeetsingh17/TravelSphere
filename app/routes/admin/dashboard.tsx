import { Link } from "react-router";
import { ArrowDown, ArrowUp, CheckCircle2, Plus } from "lucide-react";
import { ActionButton, PageHead, Panel } from "~/components/admin";
import { ColumnChart, SeatMeter } from "~/components/charts";
import { ButtonLink } from "~/components/ui";
import { cn, daysUntil, formatDay, formatWhen, money, moneyShort, plural } from "~/lib/format";
import { pendingBookings, pendingCount } from "~/server/bookings.server";
import { dashboardStats, departuresToWatch, monthlyRevenue } from "~/server/reports.server";
import type { Route } from "./+types/dashboard";

export async function loader() {
    const [stats, monthly, pending, waiting, watch] = await Promise.all([dashboardStats(), monthlyRevenue(12), pendingBookings(6), pendingCount(), departuresToWatch(6)]);
    return { stats, monthly, pending, waiting, watch };
}

/** Change against the 30 days before. Says so plainly when there is nothing to compare with. */
const Change = ({ now, before }: { now: number; before: number }) => {
    if (!before) return <span className="text-sm text-ink-3">No earlier bookings to compare</span>;
    const pct = Math.round(((now - before) / before) * 100);
    const Icon = pct < 0 ? ArrowDown : ArrowUp;
    return <span className={cn("flex items-center gap-1 text-sm", pct < 0 ? "text-bad" : "text-good")}><Icon size={14} aria-hidden /> {Math.abs(pct)}% <span className="text-ink-3">vs the 30 days before</span></span>;
};

const Tile = ({ label, value, children }: { label: string; value: string; children: React.ReactNode }) => (
    <div className="card flex flex-col gap-1 p-5"><span className="text-sm text-ink-2">{label}</span><strong className="font-display text-3xl font-semibold">{value}</strong>{children}</div>
);

export default function Dashboard({ loaderData: { stats, monthly, pending, waiting, watch } }: Route.ComponentProps) {
    const { now, before, seats } = stats;
    return (
        <>
            <PageHead title="Dashboard"><ButtonLink to="/admin/bookings/new" size="sm"><Plus size={16} aria-hidden /> Phone booking</ButtonLink></PageHead>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Tile label="Confirmed revenue, 30 days" value={money(now.revenue)}><Change now={now.revenue} before={before.revenue} /></Tile>
                <Tile label="Booking requests, 30 days" value={String(now.bookings)}><Change now={now.bookings} before={before.bookings} /></Tile>
                <Tile label="Waiting for you" value={String(waiting)}><Link to="/admin/bookings?status=pending" className="text-sm font-semibold text-brand hover:underline">Open the queue</Link></Tile>
                <Tile label="Seats sold, next 60 days" value={`${seats.capacity ? Math.round((seats.booked / seats.capacity) * 100) : 0}%`}><span className="text-sm text-ink-3 tabular-nums">{seats.booked} of {plural(seats.capacity, "seat")}</span></Tile>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
                <Panel title="Requests to answer" note="Oldest first" action={<Link to="/admin/bookings?status=pending" className="text-sm font-semibold text-brand hover:underline">See all</Link>}>
                    {pending.length ? (
                        <ul className="divide-y divide-line">
                            {pending.map((b) => (
                                <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                                    <div className="min-w-48 flex-1">
                                        <Link to={`/admin/bookings/${b.id}`} className="font-semibold hover:text-brand">{b.contactName}</Link>
                                        <p className="text-sm text-ink-2">{b.tripTitle}, {formatDay(b.startDate, "short")} · {plural(b.travellers, "seat")} · {money(b.totalAmount)}</p>
                                        <p className="text-sm text-ink-3">Asked {formatWhen(b.createdAt, true)} · {b.contactPhone}</p>
                                    </div>
                                    <ActionButton action={`/admin/bookings/${b.id}`} fields={{ intent: "status", status: "confirmed" }}>Confirm</ActionButton>
                                    <ActionButton action={`/admin/bookings/${b.id}`} fields={{ intent: "status", status: "cancelled" }} variant="danger" ask={`Decline the request from ${b.contactName}? The seats go back on sale.`}>Decline</ActionButton>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="flex items-center justify-center gap-2 py-10 text-ink-2"><CheckCircle2 size={20} className="text-good" aria-hidden /> Every request has been answered.</p>
                    )}
                </Panel>
                <Panel title="Departures with room" note="Less than half full, soonest first" action={<Link to="/admin/departures" className="text-sm font-semibold text-brand hover:underline">See all</Link>}>
                    <ul className="divide-y divide-line">
                        {watch.map((d) => (
                            <li key={d.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                                <div className="min-w-0 flex-1"><Link to={`/admin/departures/${d.id}`} className="block truncate font-semibold hover:text-brand">{d.tripTitle}</Link><p className="text-sm text-ink-2">{formatDay(d.startDate, "short")}, in {plural(daysUntil(d.startDate), "day")}</p></div>
                                <SeatMeter booked={d.seatsBooked} capacity={d.capacity} />
                            </li>
                        ))}
                        {!watch.length && <li className="py-10 text-center text-ink-2">Every upcoming date is at least half full.</li>}
                    </ul>
                </Panel>
            </div>

            <Panel title="Confirmed revenue by month" note="Counted in the month the booking was made">
                <ColumnChart label="Confirmed revenue by month" points={monthly.map((m) => ({ label: formatDay(`${m.month}-01`, "medium").replace(/^\S+ /, ""), value: m.revenue, detail: plural(m.bookings, "booking") }))} format={money} axis={moneyShort} />
            </Panel>
        </>
    );
}
