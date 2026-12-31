import { Form, Link, data } from "react-router";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { ActionButton, PageHead, Panel } from "~/components/admin";
import { History } from "~/components/history";
import { StatusTag, SubmitButton, TextArea } from "~/components/ui";
import { formatDay, money, plural, today } from "~/lib/format";
import { STATUSES } from "~/lib/booking-filters";
import { requireAdmin } from "~/server/auth.server";
import { bookingHistory, getAdminBooking, NEXT_STATUS, setAdminNote, setBookingStatus } from "~/server/bookings.server";
import { attempt, uuidOr404 } from "~/server/errors.server";
import type { Route } from "./+types/booking";

export async function loader({ params }: Route.LoaderArgs) {
    const booking = await getAdminBooking(uuidOr404(params.id));
    if (!booking) throw data(null, { status: 404 });
    const next = NEXT_STATUS[booking.status].filter((s) => s !== "completed" || booking.startDate <= today());
    return { booking, next, events: await bookingHistory(booking.id) };
}

export async function action({ params, request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const id = uuidOr404(params.id);
    const form = await request.formData();
    if (form.get("intent") === "note") {
        await setAdminNote(id, String(form.get("note") ?? "").trim().slice(0, 1000));
        return { error: undefined };
    }
    const status = STATUSES.find((s) => s === form.get("status"));
    if (!status) return data({ error: "Unknown status." }, { status: 400 });
    return { error: (await attempt(() => setBookingStatus(id, status, admin.id))).error };
}

const ACTIONS = { confirmed: { label: "Confirm booking", variant: "primary" }, completed: { label: "Mark completed", variant: "primary" }, cancelled: { label: "Cancel booking", variant: "danger" } } as const;

export default function BookingPage({ loaderData: { booking: b, next, events } }: Route.ComponentProps) {
    const rows: [string, React.ReactNode][] = [
        ["Trip", <Link to={`/admin/trips/${b.tripId}`} className="text-brand hover:underline">{b.tripTitle}</Link>],
        ["Departure", <Link to={`/admin/departures/${b.departureId}`} className="text-brand hover:underline">{formatDay(b.startDate, "long")}</Link>],
        ["Seats", plural(b.travellers, "traveller")],
        ["Amount", `${money(b.totalAmount)} (${money(b.unitPrice)} each)`],
        ["Customer's notes", b.notes || "None"],
    ];
    return (
        <>
            <Link to="/admin/bookings" className="flex w-fit items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> Bookings</Link>
            <PageHead title={<span className="flex flex-wrap items-center gap-3">{b.reference} <StatusTag status={b.status} short /></span>}>
                {next.map((s) => s !== "pending" && <ActionButton key={s} fields={{ intent: "status", status: s }} variant={ACTIONS[s].variant} ask={s === "cancelled" ? `Cancel ${b.reference}? ${plural(b.travellers, "seat")} will go back on sale. This can't be undone.` : undefined}>{ACTIONS[s].label}</ActionButton>)}
            </PageHead>
            <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
                <div className="flex flex-col gap-6">
                    <Panel title="Booking"><dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-ink-2">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></Panel>
                    <Panel title="Staff notes" note="Only the team can see these">
                        <Form method="post" className="flex flex-col gap-3"><TextArea label="Note" name="note" defaultValue={b.adminNote} maxLength={1000} /><SubmitButton name="intent" value="note" size="sm" variant="outline" className="self-start">Save note</SubmitButton></Form>
                    </Panel>
                </div>
                <div className="flex flex-col gap-6">
                    <Panel title="Customer">
                        <p className="font-semibold">{b.contactName}</p>
                        <a href={`tel:${b.contactPhone}`} className="mt-2 flex items-center gap-2 text-brand hover:underline"><Phone size={16} aria-hidden /> {b.contactPhone}</a>
                        {b.contactEmail && <a href={`mailto:${b.contactEmail}`} className="mt-2 flex items-center gap-2 break-all text-brand hover:underline"><Mail size={16} className="shrink-0" aria-hidden /> {b.contactEmail}</a>}
                        <p className="mt-3 text-sm text-ink-3">{b.source === "phone" ? "Booked by phone" : "Booked on the website"}</p>
                    </Panel>
                    <Panel title="History"><History events={events} showActor /></Panel>
                </div>
            </div>
        </>
    );
}
