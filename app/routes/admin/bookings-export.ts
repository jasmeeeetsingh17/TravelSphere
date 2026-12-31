import { readBookingFilters } from "~/lib/booking-filters";
import { toCsv } from "~/lib/csv";
import { today } from "~/lib/format";
import { requireAdmin } from "~/server/auth.server";
import { exportBookings } from "~/server/bookings.server";
import type { Route } from "./+types/bookings-export";

/** Downloads the bookings currently filtered on the bookings page. */
export async function loader({ request, context }: Route.LoaderArgs) {
    requireAdmin(context); // checked here as well because this file holds customers' contact details
    const rows = await exportBookings(readBookingFilters(request));
    const csv = toCsv([
        ["Reference", "Status", "Customer", "Phone", "Email", "Trip", "Departure", "Travellers", "Price per person", "Total", "Source", "Received"],
        ...rows.map((b) => [b.reference, b.status, b.contactName, b.contactPhone, b.contactEmail, b.tripTitle, b.startDate, b.travellers, b.unitPrice, b.totalAmount, b.source, b.createdAt.toISOString()]),
    ]);
    // The first character tells Excel the file is UTF-8, so names display correctly
    return new Response(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookings-${today()}.csv"`, "Cache-Control": "no-store" } });
}
