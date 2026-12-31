import { Form, Link, data } from "react-router";
import { ChevronLeft, Printer } from "lucide-react";
import { ActionButton, PageHead, Panel, Table } from "~/components/admin";
import { SeatMeter } from "~/components/charts";
import { Button, Field, Notice, Select, StatusTag, SubmitButton } from "~/components/ui";
import { formatDay, money, plural, today } from "~/lib/format";
import { departureEditSchema, parse } from "~/lib/validation";
import { requireAdmin } from "~/server/auth.server";
import { cancelDeparture, getDeparture, updateDeparture } from "~/server/bookings.server";
import { attempt, uuidOr404 } from "~/server/errors.server";
import type { Route } from "./+types/departure";

export async function loader({ params }: Route.LoaderArgs) {
    const found = await getDeparture(uuidOr404(params.id));
    if (!found) throw data(null, { status: 404 });
    return { ...found, editable: found.departure.status !== "cancelled" && found.departure.startDate > today() };
}

export async function action({ params, request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const id = uuidOr404(params.id);
    const form = await request.formData();
    const reply = (r: { done?: string; error?: string; errors?: Record<string, string> }) => ({ done: r.done, error: r.error, errors: r.errors });
    if (form.get("intent") === "cancel") return reply({ error: (await attempt(() => cancelDeparture(id, admin.id))).error });
    const input = parse(departureEditSchema, form);
    if (!input.ok) return data(reply({ errors: input.errors }), { status: 400 });
    const result = await attempt(() => updateDeparture(id, input.data));
    return reply(result.ok ? { done: "Saved." } : { error: result.error });
}

export default function DeparturePage({ loaderData: { departure: d, passengers, editable }, actionData }: Route.ComponentProps) {
    const going = passengers.filter((p) => p.status !== "cancelled");
    return (
        <>
            <Link to="/admin/departures" className="no-print flex w-fit items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> Departures</Link>
            <PageHead title={d.tripTitle}><Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print list</Button></PageHead>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3"><p className="text-lg">{formatDay(d.startDate, "long")}, {plural(d.durationDays, "day")}</p><SeatMeter booked={d.seatsBooked} capacity={d.capacity} className="w-48" />{d.status === "cancelled" && <strong className="text-bad">This departure is cancelled</strong>}</div>
            {editable && (
                <Panel title="Settings" className="no-print">
                    <Form method="post" className="flex flex-col gap-4">
                        <Notice tone="good">{actionData?.done}</Notice><Notice>{actionData?.error}</Notice>
                        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-start">
                            <Field label="Seats" name="capacity" type="number" min={Math.max(1, d.seatsBooked)} max={200} defaultValue={d.capacity} error={actionData?.errors?.capacity} />
                            <Field label="Special price" name="priceOverride" type="number" min={1} defaultValue={d.priceOverride ?? ""} placeholder={String(d.basePrice)} error={actionData?.errors?.priceOverride} />
                            <Select label="Booking" name="status" defaultValue={d.status}><option value="open">On sale</option><option value="closed">Closed</option></Select>
                            <SubmitButton className="sm:mt-6.5">Save</SubmitButton>
                        </div>
                    </Form>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <p className="text-sm text-ink-2">A new price applies to new bookings only.</p>
                        <ActionButton fields={{ intent: "cancel" }} variant="danger" ask={`Cancel this departure? ${plural(going.length, "booking")} on it will be cancelled too. This can't be undone.`}>Cancel departure</ActionButton>
                    </div>
                </Panel>
            )}
            <h2 className="text-2xl font-semibold">Passenger list</h2>
            <Table head={["Customer", "Phone", "Seats", "Amount", "Status"]} empty="Nobody has booked this date yet.">
                {passengers.map((p) => (
                    <tr key={p.id} className={p.status === "cancelled" ? "no-print text-ink-3" : ""}>
                        <td><Link to={`/admin/bookings/${p.id}`} className="font-semibold hover:text-brand">{p.contactName}</Link><span className="block text-sm text-ink-3">{p.reference}</span></td>
                        <td className="whitespace-nowrap">{p.contactPhone}</td><td className="tabular-nums">{p.travellers}</td><td className="tabular-nums">{money(p.totalAmount)}</td><td><StatusTag status={p.status} short /></td>
                    </tr>
                ))}
            </Table>
        </>
    );
}
