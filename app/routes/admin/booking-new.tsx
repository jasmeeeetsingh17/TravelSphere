import { useState } from "react";
import { Form, data, redirect } from "react-router";
import { PageHead } from "~/components/admin";
import { Field, Notice, Select, SubmitButton, TextArea } from "~/components/ui";
import { formatDay, money, plural } from "~/lib/format";
import { MAX_TRAVELLERS, parse, phoneBookingSchema } from "~/lib/validation";
import { requireAdmin } from "~/server/auth.server";
import { createBooking, openDepartures } from "~/server/bookings.server";
import { attempt } from "~/server/errors.server";
import type { Route } from "./+types/booking-new";

export const loader = async () => ({ departures: await openDepartures() });

export async function action({ request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const form = parse(phoneBookingSchema, await request.formData());
    if (!form.ok) return data({ errors: form.errors, error: undefined }, { status: 400 });
    const { confirmed, ...input } = form.data;
    const result = await attempt(() => createBooking({ ...input, userId: null, actorId: admin.id, status: confirmed ? "confirmed" : "pending" }));
    if (!result.ok) return data({ errors: undefined, error: result.error }, { status: 409 });
    return redirect(`/admin/bookings/${result.data.id}`);
}

export default function NewBooking({ loaderData: { departures }, actionData }: Route.ComponentProps) {
    const trips = [...new Map(departures.map((d) => [d.tripId, d.tripTitle]))];
    const [tripId, setTripId] = useState("");
    const [departureId, setDepartureId] = useState("");
    const [travellers, setTravellers] = useState(1);
    const dates = departures.filter((d) => d.tripId === tripId);
    const date = dates.find((d) => d.id === departureId);
    const errors = actionData?.errors ?? {};
    return (
        <>
            <PageHead title="Phone booking" />
            <Form method="post" className="card flex max-w-3xl flex-col gap-5 p-5 sm:p-7">
                <Notice>{actionData?.error}</Notice>
                <div className="grid gap-5 sm:grid-cols-2">
                    <Select label="Trip" value={tripId} required onChange={(e) => { setTripId(e.target.value); setDepartureId(""); }}><option value="">Choose a trip</option>{trips.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</Select>
                    <Select label="Departure" name="departureId" value={departureId} required disabled={!tripId} onChange={(e) => setDepartureId(e.target.value)} error={errors.departureId}><option value="">Choose a date</option>{dates.map((d) => <option key={d.id} value={d.id}>{formatDay(d.startDate)} ({plural(d.capacity - d.seatsBooked, "seat")} left)</option>)}</Select>
                    <Field label="Customer name" name="contactName" required error={errors.contactName} />
                    <Field label="Phone" name="contactPhone" type="tel" required error={errors.contactPhone} />
                    <Field label="Email (optional)" name="contactEmail" type="email" error={errors.contactEmail} />
                    <Field label="Travellers" name="travellers" type="number" min={1} max={Math.min(MAX_TRAVELLERS, date ? date.capacity - date.seatsBooked : MAX_TRAVELLERS)} value={travellers} onChange={(e) => setTravellers(Number(e.target.value))} required error={errors.travellers} />
                </div>
                <TextArea label="Notes (optional)" name="notes" maxLength={500} error={errors.notes} />
                <label className="flex items-center gap-2.5"><input type="checkbox" name="confirmed" defaultChecked className="size-4 accent-brand" /> Confirmed on the call</label>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
                    <p>{date ? <>Total <strong className="ml-1 text-lg tabular-nums">{money((date.priceOverride ?? date.basePrice) * travellers)}</strong></> : <span className="text-ink-2">Pick a date to see the total.</span>}</p>
                    <SubmitButton>Save booking</SubmitButton>
                </div>
            </Form>
        </>
    );
}
