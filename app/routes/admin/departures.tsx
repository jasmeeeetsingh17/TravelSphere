import { Form, Link, data, useSearchParams, useSubmit } from "react-router";
import { PageHead, Panel, Table, Tabs } from "~/components/admin";
import { SeatMeter } from "~/components/charts";
import { Field, Notice, Select, SubmitButton, Tag } from "~/components/ui";
import { daysUntil, formatDay, money, plural, today } from "~/lib/format";
import { departureSchema, parse } from "~/lib/validation";
import { adminDepartures, createDeparture } from "~/server/bookings.server";
import { attempt } from "~/server/errors.server";
import { adminTrips } from "~/server/trips.server";
import type { Route } from "./+types/departures";

export async function loader({ request }: Route.LoaderArgs) {
    const p = new URL(request.url).searchParams;
    const when = p.get("when") === "past" ? ("past" as const) : ("upcoming" as const);
    const trips = (await adminTrips({})).filter((t) => t.status !== "archived").map((t) => ({ id: t.id, title: t.title })).sort((a, b) => a.title.localeCompare(b.title));
    const tripId = trips.find((t) => t.id === p.get("trip"))?.id;
    return { rows: await adminDepartures({ when, tripId }), trips, tripId, when, tomorrow: today(1) };
}

export async function action({ request }: Route.ActionArgs) {
    const form = parse(departureSchema, await request.formData());
    if (!form.ok) return data({ errors: form.errors, error: undefined, done: undefined }, { status: 400 });
    const result = await attempt(() => createDeparture(form.data));
    if (!result.ok) return data({ errors: undefined, error: result.error, done: undefined }, { status: 409 });
    return { errors: undefined, error: undefined, done: `Added ${formatDay(form.data.startDate)} with ${plural(form.data.capacity, "seat")}.` };
}

export const DepartureTag = ({ status, full }: { status: string; full: boolean }) =>
    status === "cancelled" ? <Tag>Cancelled</Tag> : status === "closed" ? <Tag tone="warn">Closed</Tag> : full ? <Tag tone="brand">Full</Tag> : <Tag tone="good">On sale</Tag>;

export default function Departures({ loaderData: { rows, trips, tripId, when, tomorrow }, actionData }: Route.ComponentProps) {
    const [params] = useSearchParams();
    const submit = useSubmit();
    const tab = (value: string) => { const next = new URLSearchParams(params); next.set("when", value); return `?${next}`; };
    const errors = actionData?.errors ?? {};
    return (
        <>
            <PageHead title="Departures" />
            <Panel title="Add a date">
                <Form method="post" key={actionData?.done} className="flex flex-col gap-4">
                    <Notice tone="good">{actionData?.done}</Notice>
                    <Notice>{actionData?.error}</Notice>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_0.7fr_1fr_auto] xl:items-start">
                        <Select label="Trip" name="tripId" defaultValue={tripId ?? ""} required error={errors.tripId}><option value="">Choose a trip</option>{trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>
                        <Field label="Start date" name="startDate" type="date" min={tomorrow} required error={errors.startDate} />
                        <Field label="Seats" name="capacity" type="number" min={1} max={200} defaultValue={12} required error={errors.capacity} />
                        <Field label="Special price" name="priceOverride" type="number" min={1} placeholder="Trip price" error={errors.priceOverride} />
                        <SubmitButton className="xl:mt-6.5">Add date</SubmitButton>
                    </div>
                </Form>
            </Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs items={[{ to: tab("upcoming"), label: "Upcoming", active: when === "upcoming" }, { to: tab("past"), label: "Past", active: when === "past" }]} />
                <Form onChange={(e) => submit(e.currentTarget)}><input type="hidden" name="when" value={when} /><select name="trip" aria-label="Filter by trip" defaultValue={tripId ?? ""} className="input"><option value="">All trips</option>{trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Form>
            </div>
            <Table head={["Departs", "Trip", "Seats sold", "Price", "Status"]} empty="No departures here.">
                {rows.map((d) => (
                    <tr key={d.id} className="relative hover:bg-sunken/50">
                        <td className="whitespace-nowrap"><Link to={`/admin/departures/${d.id}`} className="font-semibold after:absolute after:inset-0 hover:text-brand">{formatDay(d.startDate)}</Link>{when === "upcoming" && <span className="block text-sm text-ink-3">in {plural(daysUntil(d.startDate), "day")}</span>}</td>
                        <td className="min-w-52">{d.tripTitle}</td>
                        <td><SeatMeter booked={d.seatsBooked} capacity={d.capacity} /></td>
                        <td className="tabular-nums">{money(d.priceOverride ?? d.basePrice)}{d.priceOverride && <span className="block text-sm text-ink-3">special</span>}</td>
                        <td><DepartureTag status={d.status} full={d.seatsBooked >= d.capacity} /></td>
                    </tr>
                ))}
            </Table>
        </>
    );
}
