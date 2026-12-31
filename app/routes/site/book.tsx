import { useState } from "react";
import { Form, Link, data, redirect, useSearchParams } from "react-router";
import { CalendarX, ChevronLeft } from "lucide-react";
import { ButtonLink, Empty, Field, Notice, Select, SubmitButton, TextArea } from "~/components/ui";
import { addDays, formatDay, money, plural } from "~/lib/format";
import { useUser } from "~/lib/use-user";
import { bookingSchema, MAX_TRAVELLERS, parse } from "~/lib/validation";
import { requireUser } from "~/server/auth.server";
import { createBooking, getDepartureForBooking } from "~/server/bookings.server";
import { attempt, uuidOr404 } from "~/server/errors.server";
import type { Route } from "./+types/book";

export const meta = () => [{ title: "Request a booking | TravelSphere" }];

export async function loader({ params, request, context }: Route.LoaderArgs) {
    requireUser(request, context);
    const departure = await getDepartureForBooking(uuidOr404(params.departureId));
    if (!departure) throw data(null, { status: 404 });
    return { departure };
}

export async function action({ params, request, context }: Route.ActionArgs) {
    const user = requireUser(request, context);
    const form = parse(bookingSchema, { ...Object.fromEntries(await request.formData()), departureId: params.departureId });
    if (!form.ok) return data({ errors: form.errors, error: undefined }, { status: 400 });
    const result = await attempt(() => createBooking({ ...form.data, userId: user.id, actorId: user.id }));
    if (!result.ok) return data({ errors: undefined, error: result.error }, { status: 409 });
    return redirect(`/account/bookings/${result.data.reference}?new=1`);
}

export default function Book({ loaderData: { departure: d }, actionData }: Route.ComponentProps) {
    const user = useUser();
    const [params] = useSearchParams();
    const max = Math.min(MAX_TRAVELLERS, d.seatsLeft);
    const [travellers, setTravellers] = useState(Math.min(max, Math.max(1, Math.floor(Number(params.get("travellers"))) || 1)));
    const errors = actionData?.errors ?? {};

    if (!d.open)
        return (
            <div className="wrapper max-w-2xl py-16">
                {actionData?.error && <div className="mb-5"><Notice>{actionData.error}</Notice></div>}
                <Empty Icon={CalendarX} title="This date is no longer open" action={<ButtonLink to={`/trips/${d.slug}`}>See other dates</ButtonLink>}>It has sold out or booking has closed.</Empty>
            </div>
        );
    return (
        <div className="wrapper max-w-5xl pt-6 pb-20">
            <Link to={`/trips/${d.slug}`} className="flex w-fit items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> Back to the trip</Link>
            <h1 className="mt-4 mb-8 text-4xl font-semibold sm:text-5xl">Request your seats</h1>
            <Form method="post" className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
                <div className="card flex flex-col gap-5 p-5 sm:p-7">
                    <Notice>{actionData?.error}</Notice>
                    <Select label="Travellers" name="travellers" value={travellers} onChange={(e) => setTravellers(Number(e.target.value))} error={errors.travellers} className="max-w-56">
                        {Array.from({ length: max }, (_, i) => <option key={i} value={i + 1}>{plural(i + 1, "traveller")}</option>)}
                    </Select>
                    <Field label="Full name" name="contactName" autoComplete="name" required defaultValue={user?.name} error={errors.contactName} />
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Email" name="contactEmail" type="email" autoComplete="email" required defaultValue={user?.email} error={errors.contactEmail} />
                        <Field label="Phone" name="contactPhone" type="tel" autoComplete="tel" required defaultValue={user?.phone ?? ""} error={errors.contactPhone} hint="We call this number to confirm." />
                    </div>
                    <TextArea label="Anything we should know? (optional)" name="notes" maxLength={500} placeholder="Food, rooms, pick-up point" error={errors.notes} />
                </div>
                <aside className="card overflow-hidden lg:sticky lg:top-22">
                    <img src={d.imageUrl} alt="" className="h-36 w-full object-cover" />
                    <div className="flex flex-col gap-4 p-5">
                        <div><h2 className="text-xl font-semibold">{d.tripTitle}</h2><p className="text-ink-2">{formatDay(d.startDate, "short")} to {formatDay(addDays(d.startDate, d.durationDays - 1))} · {plural(d.durationDays, "day")}</p></div>
                        <dl className="flex flex-col gap-2 border-t border-line pt-4 tabular-nums">
                            <div className="flex justify-between text-ink-2"><dt>{money(d.price)} × {travellers}</dt><dd>{money(d.price * travellers)}</dd></div>
                            <div className="flex justify-between text-lg font-semibold"><dt>Total</dt><dd>{money(d.price * travellers)}</dd></div>
                        </dl>
                        <SubmitButton size="lg">Send request</SubmitButton>
                        <p className="text-center text-sm text-ink-2">Your seats are held as soon as you send this. You pay only after we confirm.</p>
                    </div>
                </aside>
            </Form>
        </div>
    );
}
