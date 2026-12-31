import type { BookingStatus } from "~/db/schema";

export const STATUSES: BookingStatus[] = ["pending", "confirmed", "completed", "cancelled"];

/** Reads the bookings page's search and status from its address. The page and the CSV export share it. */
export const readBookingFilters = (request: Request) => {
    const p = new URL(request.url).searchParams;
    return { q: p.get("q")?.trim().slice(0, 80) || undefined, status: STATUSES.find((s) => s === p.get("status")), page: Math.min(10_000, Math.max(1, Math.floor(Number(p.get("page"))) || 1)) };
};
