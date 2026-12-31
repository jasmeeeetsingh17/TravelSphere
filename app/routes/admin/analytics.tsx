import { PageHead, Panel, Tabs } from "~/components/admin";
import { BarList, ColumnChart } from "~/components/charts";
import { formatDay, money, moneyShort, plural } from "~/lib/format";
import { analytics } from "~/server/reports.server";
import type { Route } from "./+types/analytics";

const RANGES = [3, 6, 12];

export async function loader({ request }: Route.LoaderArgs) {
    const months = RANGES.find((r) => String(r) === new URL(request.url).searchParams.get("months")) ?? 12;
    return { months, ...(await analytics(months)) };
}

export default function Analytics({ loaderData: { months, monthly, byState, byStyle, byTrip, statuses, customers } }: Route.ComponentProps) {
    const label = (m: string) => formatDay(`${m}-01`, "medium").replace(/^\S+ /, "");
    const n = (s: string) => statuses[s] ?? 0;
    const all = n("pending") + n("confirmed") + n("completed") + n("cancelled");
    const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");
    const revenue = monthly.reduce((t, m) => t + m.revenue, 0);
    const paid = n("confirmed") + n("completed");
    const facts = [
        ["Confirmed revenue", money(revenue)],
        ["Average booking", paid ? money(revenue / paid) : "None yet"],
        ["Requests that were confirmed", pct(paid, all)],
        ["Cancelled", pct(n("cancelled"), all)],
        ["Customers who came back", pct(customers.repeat, customers.total)],
    ];
    const rows = (list: { label: string; revenue: number; people: number }[]) => list.map((r) => ({ label: r.label, value: r.revenue, detail: plural(r.people, "traveller") }));
    return (
        <>
            <PageHead title="Analytics"><Tabs items={RANGES.map((r) => ({ to: `?months=${r}`, label: `${r} months`, active: r === months }))} /></PageHead>
            <dl className="card grid gap-5 p-5 sm:grid-cols-3 xl:grid-cols-5">{facts.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm text-ink-2">{k}</dt><dd className="font-display text-2xl font-semibold">{v}</dd></div>)}</dl>
            <div className="grid gap-6 xl:grid-cols-2">
                <Panel title="Confirmed revenue"><ColumnChart label="Confirmed revenue by month" points={monthly.map((m) => ({ label: label(m.month), value: m.revenue }))} format={money} axis={moneyShort} /></Panel>
                <Panel title="Booking requests"><ColumnChart label="Booking requests by month" points={monthly.map((m) => ({ label: label(m.month), value: m.bookings }))} format={(v) => plural(v, "request")} axis={(v) => String(+v.toFixed(1))} /></Panel>
                <Panel title="Best-selling trips" note="By confirmed revenue"><BarList points={rows(byTrip.map((t) => ({ ...t, label: t.title })))} format={moneyShort} /></Panel>
                <Panel title="Revenue by state"><BarList points={rows(byState)} format={moneyShort} /></Panel>
                <Panel title="Revenue by travel style" className="xl:col-span-2"><BarList points={rows(byStyle)} format={moneyShort} /></Panel>
            </div>
        </>
    );
}
