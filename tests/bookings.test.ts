import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "~/db/client.server";
import { bookings, departures, type User } from "~/db/schema";
import { today } from "~/lib/format";
import { addReview, bookingHistory, cancelDeparture, cancelOwnBooking, createBooking, getOwnBooking, setBookingStatus, updateDeparture } from "~/server/bookings.server";
import { deleteTrip } from "~/server/trips.server";
import { contact, makeDeparture, makeTrip, makeUser } from "./helpers";

let admin: User, asha: User, rohan: User;
beforeAll(async () => {
    [admin, asha, rohan] = await Promise.all([makeUser("admin"), makeUser(), makeUser()]);
});

const seats = async (id: string) => (await db.select().from(departures).where(eq(departures.id, id)))[0].seatsBooked;
const book = (departureId: string, user: User | null, travellers = 2, extra = {}) =>
    createBooking({ ...contact, departureId, travellers, userId: user?.id ?? null, actorId: user?.id ?? admin.id, ...extra });

describe("creating a booking", () => {
    it("holds seats, uses the database price and records history", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        const b = await book(dep.id, asha, 3);
        expect(b).toMatchObject({ status: "pending", unitPrice: 10_000, totalAmount: 30_000, source: "website" });
        expect(await seats(dep.id)).toBe(3);
        expect(await bookingHistory(b.id)).toHaveLength(1);
    });

    it("uses the price set for that date", async () => {
        const dep = await makeDeparture((await makeTrip()).id, { priceOverride: 8_500 });
        expect((await book(dep.id, asha, 2)).totalAmount).toBe(17_000);
    });

    it("never oversells when many people book at once", async () => {
        const dep = await makeDeparture((await makeTrip()).id, { capacity: 5 });
        const results = await Promise.allSettled(Array.from({ length: 8 }, () => book(dep.id, null, 2)));
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
        expect(await seats(dep.id)).toBe(4);
        await expect(book(dep.id, null, 2)).rejects.toThrow("Only 1 seat is left");
    });

    it("refuses a duplicate booking and gives its seats back", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        await book(dep.id, asha);
        await expect(book(dep.id, asha)).rejects.toThrow("already have a booking");
        expect(await seats(dep.id)).toBe(2);
    });

    it("refuses past, closed and unpublished departures", async () => {
        const trip = await makeTrip();
        const past = await makeDeparture(trip.id, { startDate: today() });
        const closed = await makeDeparture(trip.id, { status: "closed" });
        const draft = await makeDeparture((await makeTrip({ status: "draft" })).id);
        for (const d of [past, closed]) await expect(book(d.id, asha)).rejects.toThrow("no longer open");
        await expect(book(draft.id, asha)).rejects.toThrow("not open for booking");
        expect(await seats(draft.id)).toBe(0);
    });
});

describe("changing a booking", () => {
    it("gives seats back once when cancelled, and cancelled is final", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        const b = await book(dep.id, asha, 4);
        await setBookingStatus(b.id, "cancelled", admin.id);
        expect(await seats(dep.id)).toBe(0);
        await expect(setBookingStatus(b.id, "cancelled", admin.id)).rejects.toThrow("already cancelled");
        await expect(setBookingStatus(b.id, "confirmed", admin.id)).rejects.toThrow("already cancelled");
        expect(await seats(dep.id)).toBe(0);
    });

    it("cannot complete a trip that has not started", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        const b = await book(dep.id, asha);
        await setBookingStatus(b.id, "confirmed", admin.id);
        await expect(setBookingStatus(b.id, "completed", admin.id)).rejects.toThrow("hasn't started");
        expect((await db.select().from(bookings).where(eq(bookings.id, b.id)))[0].status).toBe("confirmed");
    });

    it("lets travellers cancel only their own booking, and only in time", async () => {
        const trip = await makeTrip();
        const far = await makeDeparture(trip.id);
        const near = await makeDeparture(trip.id, { startDate: today(5) });
        const b = await book(far.id, asha);
        const late = await book(near.id, asha);
        await setBookingStatus(late.id, "confirmed", admin.id);

        expect(await getOwnBooking(b.reference, rohan.id)).toBeNull();
        await expect(cancelOwnBooking(b.reference, rohan.id)).rejects.toThrow("not found");
        await cancelOwnBooking(b.reference, asha.id);
        expect(await seats(far.id)).toBe(0);
        await expect(cancelOwnBooking(late.reference, asha.id)).rejects.toThrow("can't be cancelled online");
    });

    it("cancels every active booking with the departure", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        const a = await book(dep.id, asha);
        const b = await book(dep.id, rohan);
        await setBookingStatus(b.id, "confirmed", admin.id);
        expect(await cancelDeparture(dep.id, admin.id)).toBe(2);
        expect(await seats(dep.id)).toBe(0);
        expect((await getOwnBooking(a.reference, asha.id))?.status).toBe("cancelled");
    });

    it("keeps capacity at or above the seats booked", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        await book(dep.id, asha, 4);
        await expect(updateDeparture(dep.id, { capacity: 3, priceOverride: null, status: "open" })).rejects.toThrow("Capacity can't be lower");
        await updateDeparture(dep.id, { capacity: 4, priceOverride: null, status: "closed" });
    });
});

describe("reviews and records", () => {
    it("accepts one review, only after the trip is completed", async () => {
        const dep = await makeDeparture((await makeTrip()).id);
        const b = await book(dep.id, asha);
        const review = { rating: 5, comment: "Wonderful from start to finish." };
        await expect(addReview(b.reference, asha.id, review)).rejects.toThrow("once it is completed");
        await setBookingStatus(b.id, "confirmed", admin.id);
        await db.update(departures).set({ startDate: today(-1) }).where(eq(departures.id, dep.id));
        await setBookingStatus(b.id, "completed", admin.id);
        await addReview(b.reference, asha.id, review);
        await expect(addReview(b.reference, asha.id, review)).rejects.toThrow("already reviewed");
    });

    it("does not delete a trip that has bookings", async () => {
        const trip = await makeTrip();
        await book((await makeDeparture(trip.id)).id, asha);
        await expect(deleteTrip(trip.id)).rejects.toThrow("Archive it instead");
        await deleteTrip((await makeTrip()).id);
    });
});
