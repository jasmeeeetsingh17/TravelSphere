import { Form, Link, data, useSearchParams } from "react-router";
import { ChevronLeft, Printer, Star } from "lucide-react";
import { History } from "~/components/history";
import { Itinerary } from "~/components/itinerary";
import { Button, Notice, Stars, StatusTag, SubmitButton, TextArea } from "~/components/ui";
import { addDays, formatDay, money, plural } from "~/lib/format";
import { CONTACT } from "~/lib/site";
import { parse, reviewSchema } from "~/lib/validation";
import { requireUser } from "~/server/auth.server";
import { addReview, bookingHistory, cancelOwnBooking, canTravellerCancel, getOwnBooking, tripDays } from "~/server/bookings.server";
import { attempt } from "~/server/errors.server";
import type { Route } from "./+types/booking";

export const meta = ({ params }: Route.MetaArgs) => [{ title: `Booking ${params.reference} | TravelSphere` }];

export async function loader({ params, request, context }: Route.LoaderArgs) {
    const booking = await getOwnBooking(params.reference, requireUser(request, context).id);
    if (!booking) throw data(null, { status: 404 });
    const [events, days] = await Promise.all([bookingHistory(booking.id), tripDays(booking.tripId)]);
    return { booking, events, days, canCancel: canTravellerCancel(booking) };
}

export async function action({ params, request, context }: Route.ActionArgs) {
    const user = requireUser(request, context);
    const form = await request.formData();
    if (form.get("intent") === "cancel") {
        const result = await attempt(() => cancelOwnBooking(params.reference, user.id));
        return { done: result.ok ? "Your booking is cancelled and the seats are released." : undefined, error: result.error, errors: undefined };
    }
    const review = parse(reviewSchema, form);
    if (!review.ok) return data({ errors: review.errors, error: undefined, done: undefined }, { status: 400 });
    const result = await attempt(() => addReview(params.reference, user.id, review.data));
    return { done: result.ok ? "Thank you. Your review is now on the trip page." : undefined, error: result.error, errors: undefined };
}

export default function BookingPage({ loaderData: { booking: b, events, days, canCancel }, actionData }: Route.ComponentProps) {
    const [params] = useSearchParams();
    const rows = [["Dates", `${formatDay(b.startDate, "long")} to ${formatDay(addDays(b.startDate, b.durationDays - 1), "long")}`], ["Travellers", plural(b.travellers, "traveller")], ["Contact", `${b.contactName}, ${b.contactPhone}`], ["Price", `${money(b.unitPrice)} × ${b.travellers}`], ["Total", money(b.totalAmount)]];
    return (
        <div className="wrapper max-w-5xl pt-6 pb-20">
            <Link to="/account" className="no-print flex w-fit items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> My trips</Link>
            <div className="mt-4 flex flex-col gap-3">
                {params.has("new") && b.status === "pending" && !actionData && <Notice tone="good">Request sent. Your seats are held, and we'll call {b.contactPhone} to confirm.</Notice>}
                <Notice tone="good">{actionData?.done}</Notice>
                <Notice>{actionData?.error}</Notice>
            </div>
            <header className="mt-5 mb-8 flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                    <StatusTag status={b.status} />
                    <h1 className="text-4xl font-semibold sm:text-5xl"><Link to={`/trips/${b.slug}`} className="hover:text-brand">{b.tripTitle}</Link></h1>
                    <p className="text-ink-2">Booking reference <strong className="text-ink">{b.reference}</strong></p>
                </div>
                <Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print</Button>
            </header>
            <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:items-start">
                <div className="flex flex-col gap-8">
                    <dl className="card divide-y divide-line px-5 sm:px-6">
                        {rows.map(([k, v]) => <div key={k} className="grid gap-1 py-3.5 sm:grid-cols-[9rem_1fr]"><dt className="text-ink-2">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
                        {b.notes && <div className="grid gap-1 py-3.5 sm:grid-cols-[9rem_1fr]"><dt className="text-ink-2">Your notes</dt><dd>{b.notes}</dd></div>}
                    </dl>

                    {b.status === "completed" && (
                        <section className="card no-print p-5 sm:p-6">
                            {b.reviewId ? (
                                <div className="flex flex-col gap-2"><h2 className="text-2xl font-semibold">Your review</h2><Stars value={b.rating!} /><p className="leading-7 text-ink-2">{b.comment}</p></div>
                            ) : (
                                <Form method="post" className="flex flex-col gap-4">
                                    <h2 className="text-2xl font-semibold">How was it?</h2>
                                    <fieldset>
                                        <legend className="mb-1.5 text-sm font-semibold">Rating</legend>
                                        {/* Right to left in the page so picking a star also fills the ones before it */}
                                        <div className="flex w-fit flex-row-reverse">
                                            {[5, 4, 3, 2, 1].map((n) => (
                                                <label key={n} className="peer cursor-pointer p-1 text-line peer-hover:text-marigold hover:text-marigold has-checked:text-marigold peer-has-checked:text-marigold has-focus-visible:outline-2 has-focus-visible:outline-brand">
                                                    <input type="radio" name="rating" value={n} className="sr-only" aria-label={plural(n, "star")} /><Star size={30} className="fill-current" aria-hidden />
                                                </label>
                                            ))}
                                        </div>
                                        {actionData?.errors?.rating && <p className="text-sm text-bad">{actionData.errors.rating}</p>}
                                    </fieldset>
                                    <TextArea label="Your review" name="comment" maxLength={1000} placeholder="What should other travellers know?" error={actionData?.errors?.comment} />
                                    <SubmitButton className="self-start">Post review</SubmitButton>
                                </Form>
                            )}
                        </section>
                    )}
                    {b.status !== "cancelled" && <section><h2 className="mb-4 text-2xl font-semibold">Your plan</h2><Itinerary days={days} openDays={days.length} /></section>}
                </div>
                <aside className="flex flex-col gap-5">
                    <section className="card p-5"><h2 className="mb-4 text-xl font-semibold">Progress</h2><History events={events} /></section>
                    <section className="card no-print flex flex-col gap-3 p-5">
                        <h2 className="text-xl font-semibold">Need a change?</h2>
                        <p className="text-ink-2">Call <a href={CONTACT.phoneHref} className="font-semibold text-brand">{CONTACT.phone}</a>, {CONTACT.hours}.</p>
                        {canCancel && (
                            <Form method="post" onSubmit={(e) => { if (!confirm("Cancel this booking? Your seats go back on sale and this can't be undone.")) e.preventDefault(); }}>
                                <SubmitButton name="intent" value="cancel" variant="danger" size="sm">Cancel booking</SubmitButton>
                            </Form>
                        )}
                    </section>
                </aside>
            </div>
        </div>
    );
}
