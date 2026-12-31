import { Form, Link, useSearchParams } from "react-router";
import { Download, Plus, Search } from "lucide-react";
import { PageHead, Table, Tabs } from "~/components/admin";
import { Button, ButtonLink, Pager, StatusTag } from "~/components/ui";
import { formatDay, formatWhen, money } from "~/lib/format";
import { readBookingFilters, STATUSES } from "~/lib/booking-filters";
import { adminBookings, BOOKINGS_PER_PAGE } from "~/server/bookings.server";
import type { Route } from "./+types/bookings";

export async function loader({ request }: Route.LoaderArgs) {
    const filters = readBookingFilters(request);
    const result = await adminBookings(filters);
    return { ...result, filters, pages: Math.ceil(result.total / BOOKINGS_PER_PAGE) };
}

export default function Bookings({ loaderData: { rows, counts, filters, pages } }: Route.ComponentProps) {
    const [params] = useSearchParams();
    const to = (status?: string) => `?${new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), ...(status ? { status } : {}) })}`;
    return (
        <>
            <PageHead title="Bookings">
                <ButtonLink to={`/admin/bookings/export${to(filters.status)}`} reloadDocument variant="outline" size="sm"><Download size={16} aria-hidden /> Export CSV</ButtonLink>
                <ButtonLink to="/admin/bookings/new" size="sm"><Plus size={16} aria-hidden /> Phone booking</ButtonLink>
            </PageHead>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs items={[{ to: to(), label: "All", active: !filters.status }, ...STATUSES.map((s) => ({ to: to(s), label: s[0].toUpperCase() + s.slice(1), count: counts[s] ?? 0, active: filters.status === s }))]} />
                <Form role="search" className="flex w-full gap-2 sm:w-auto" key={filters.q}>
                    {filters.status && <input type="hidden" name="status" value={filters.status} />}
                    <input name="q" type="search" defaultValue={filters.q} aria-label="Search bookings" placeholder="Name, phone, reference or trip" className="input sm:w-72" />
                    <Button type="submit" variant="outline" className="px-3.5" aria-label="Search"><Search size={18} /></Button>
                </Form>
            </div>
            <Table head={["Customer", "Trip", "Departs", "Seats", "Amount", "Status", "Received"]} empty="No bookings match.">
                {rows.map((b) => (
                    <tr key={b.id} className="relative hover:bg-sunken/50">
                        <td className="whitespace-nowrap"><Link to={`/admin/bookings/${b.id}`} className="font-semibold after:absolute after:inset-0 hover:text-brand">{b.contactName}</Link><span className="block text-sm text-ink-3">{b.reference}{b.source === "phone" && " · phone"}</span></td>
                        <td className="min-w-52">{b.tripTitle}</td>
                        <td className="whitespace-nowrap">{formatDay(b.startDate)}</td>
                        <td className="tabular-nums">{b.travellers}</td>
                        <td className="whitespace-nowrap tabular-nums">{money(b.totalAmount)}</td>
                        <td><StatusTag status={b.status} short /></td>
                        <td className="text-sm whitespace-nowrap text-ink-2">{formatWhen(b.createdAt)}</td>
                    </tr>
                ))}
            </Table>
            <Pager page={filters.page} pages={pages} params={params} />
        </>
    );
}
