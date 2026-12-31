/**
 * Bookings and seats. The two rules that matter most live here:
 *  1. A departure can never be oversold. Seats are taken with one conditional UPDATE inside the booking's transaction.
 *  2. A booking only moves along allowed steps, and cancelling always gives the seats back exactly once.
 */
import { randomInt } from "node:crypto";
import { and, asc, count, desc, eq, gt, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db, type Tx } from "~/db/client.server";
import { bookingEvents, bookings, departures, itineraryDays, reviews, trips, users, type BookingStatus, type Departure } from "~/db/schema";
import { daysUntil, today } from "~/lib/format";
import { AppError, isUniqueViolation } from "./errors.server";

export const NEXT_STATUS: Record<BookingStatus, BookingStatus[]> = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
};

/** Travellers can cancel a confirmed booking themselves up to this many days before departure. */
export const FREE_CANCEL_DAYS = 15;

export const canTravellerCancel = (b: { status: BookingStatus; startDate: string }) =>
    b.status === "pending" ? daysUntil(b.startDate) > 0 : b.status === "confirmed" && daysUntil(b.startDate) >= FREE_CANCEL_DAYS;

// No 0/O or 1/I, because people read references out over the phone
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const newReference = () => `TS-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

export type NewBooking = {
    departureId: string;
    travellers: number;
    contactName: string;
    contactEmail: string | null;
    contactPhone: string;
    notes: string;
    /** The signed-in traveller, or null for a phone booking. */
    userId: string | null;
    actorId: string;
    status?: "pending" | "confirmed";
};

export async function createBooking(input: NewBooking) {
    const { actorId, status = "pending", ...fields } = input;
    try {
        return await db.transaction(async (tx) => {
            // Checks and takes the seats in one statement, so two people can't both get the last seat
            const [seat] = await tx
                .update(departures)
                .set({ seatsBooked: sql`${departures.seatsBooked} + ${input.travellers}` })
                .where(
                    and(
                        eq(departures.id, input.departureId),
                        eq(departures.status, "open"),
                        gt(departures.startDate, today()),
                        lte(sql`${departures.seatsBooked} + ${input.travellers}`, departures.capacity)
                    )
                )
                .returning();
            if (!seat) throw await whyNotBookable(tx, input.departureId);

            const [trip] = await tx.select({ price: trips.pricePerPerson, status: trips.status }).from(trips).where(eq(trips.id, seat.tripId));
            if (trip.status !== "published") throw new AppError("This trip is not open for booking.", 409);

            const unitPrice = seat.priceOverride ?? trip.price; // always from the database, never from the browser
            const [booking] = await tx
                .insert(bookings)
                .values({ ...fields, reference: newReference(), tripId: seat.tripId, unitPrice, totalAmount: unitPrice * input.travellers, status, source: input.userId ? "website" : "phone" })
                .returning();
            await tx.insert(bookingEvents).values({ bookingId: booking.id, actorId, status, note: input.userId ? "Requested on the website" : "Taken over the phone" });
            return booking;
        });
    } catch (error) {
        if (input.userId && isUniqueViolation(error)) throw new AppError("You already have a booking for this date. You can see it under My trips.", 409);
        throw error;
    }
}

async function whyNotBookable(tx: Tx, departureId: string) {
    const [d] = await tx.select().from(departures).where(eq(departures.id, departureId));
    if (!d || d.status !== "open" || d.startDate <= today()) return new AppError("This date is no longer open for booking. Please pick another one.", 409);
    const left = d.capacity - d.seatsBooked;
    return new AppError(left > 0 ? `Only ${left} ${left === 1 ? "seat is" : "seats are"} left on this date.` : "This date has just sold out. Please pick another one.", 409);
}

/** Moves a booking to a new status inside a transaction, returning seats when it is cancelled. */
async function transition(tx: Tx, bookingId: string, to: BookingStatus, actorId: string, note = "") {
    const from = (Object.keys(NEXT_STATUS) as BookingStatus[]).filter((s) => NEXT_STATUS[s].includes(to));
    // Matching on the old status means two staff clicking at once can't both apply a change
    const [booking] = await tx.update(bookings).set({ status: to }).where(and(eq(bookings.id, bookingId), inArray(bookings.status, from))).returning();
    if (!booking) {
        const [now] = await tx.select({ status: bookings.status }).from(bookings).where(eq(bookings.id, bookingId));
        throw now ? new AppError(`This booking is already ${now.status}, so it can't be marked ${to}.`, 409) : new AppError("Booking not found.", 404);
    }
    if (to === "cancelled") {
        await tx.update(departures).set({ seatsBooked: sql`${departures.seatsBooked} - ${booking.travellers}` }).where(eq(departures.id, booking.departureId));
    }
    if (to === "completed") {
        const [d] = await tx.select({ startDate: departures.startDate }).from(departures).where(eq(departures.id, booking.departureId));
        if (d.startDate > today()) throw new AppError("This trip hasn't started yet, so it can't be marked completed.", 409);
    }
    await tx.insert(bookingEvents).values({ bookingId, actorId, status: to, note });
    return booking;
}

export const setBookingStatus = (bookingId: string, to: BookingStatus, actorId: string, note?: string) => db.transaction((tx) => transition(tx, bookingId, to, actorId, note));

export async function cancelOwnBooking(reference: string, userId: string) {
    const booking = await getOwnBooking(reference, userId);
    if (!booking) throw new AppError("Booking not found.", 404);
    if (!canTravellerCancel(booking)) throw new AppError("This booking can't be cancelled online any more. Please call us and we'll help.", 409);
    await setBookingStatus(booking.id, "cancelled", userId, "Cancelled by the traveller");
}

/* ---------------- Reading ---------------- */

const summary = {
    id: bookings.id, reference: bookings.reference, status: bookings.status, travellers: bookings.travellers, totalAmount: bookings.totalAmount, unitPrice: bookings.unitPrice,
    contactName: bookings.contactName, contactEmail: bookings.contactEmail, contactPhone: bookings.contactPhone, source: bookings.source, createdAt: bookings.createdAt,
    tripId: trips.id, tripTitle: trips.title, slug: trips.slug, city: trips.city, state: trips.state, imageUrl: trips.imageUrl, durationDays: trips.durationDays,
    departureId: departures.id, startDate: departures.startDate,
};
const selectBookings = () => db.select(summary).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(departures, eq(departures.id, bookings.departureId)).$dynamic();
export type BookingRow = Awaited<ReturnType<typeof selectBookings>>[number];

export const listOwnBookings = (userId: string) => selectBookings().where(eq(bookings.userId, userId)).orderBy(desc(departures.startDate));

/** A traveller's own booking. The user id is part of the query, so nobody can open someone else's. */
export async function getOwnBooking(reference: string, userId: string) {
    const [booking] = await db
        .select({ ...summary, notes: bookings.notes, reviewId: reviews.id, rating: reviews.rating, comment: reviews.comment })
        .from(bookings)
        .innerJoin(trips, eq(trips.id, bookings.tripId))
        .innerJoin(departures, eq(departures.id, bookings.departureId))
        .leftJoin(reviews, eq(reviews.bookingId, bookings.id))
        .where(and(eq(bookings.reference, reference), eq(bookings.userId, userId)));
    return booking ?? null;
}

export const bookingHistory = (bookingId: string) =>
    db
        .select({ id: bookingEvents.id, status: bookingEvents.status, note: bookingEvents.note, createdAt: bookingEvents.createdAt, actor: users.name })
        .from(bookingEvents)
        .leftJoin(users, eq(users.id, bookingEvents.actorId))
        .where(eq(bookingEvents.bookingId, bookingId))
        .orderBy(asc(bookingEvents.createdAt));

export const tripDays = (tripId: string) => db.select().from(itineraryDays).where(eq(itineraryDays.tripId, tripId)).orderBy(asc(itineraryDays.dayNumber));

/** Details for the checkout page. */
export async function getDepartureForBooking(id: string) {
    const [row] = await db
        .select({
            id: departures.id, startDate: departures.startDate, status: departures.status, seatsLeft: sql<number>`${departures.capacity} - ${departures.seatsBooked}`.mapWith(Number),
            price: sql<number>`coalesce(${departures.priceOverride}, ${trips.pricePerPerson})`.mapWith(Number),
            tripTitle: trips.title, slug: trips.slug, city: trips.city, state: trips.state, imageUrl: trips.imageUrl, durationDays: trips.durationDays, tripStatus: trips.status,
        })
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(eq(departures.id, id));
    if (!row || row.tripStatus !== "published") return null;
    return { ...row, open: row.status === "open" && row.startDate > today() && row.seatsLeft > 0 };
}

export type BookingFilters = { q?: string; status?: BookingStatus; page?: number };
export const BOOKINGS_PER_PAGE = 20;

const bookingWhere = ({ q, status }: BookingFilters): SQL | undefined => {
    const like = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null;
    return and(
        status ? eq(bookings.status, status) : undefined,
        like ? or(ilike(bookings.reference, like), ilike(bookings.contactName, like), ilike(bookings.contactPhone, like), ilike(bookings.contactEmail, like), ilike(trips.title, like)) : undefined
    );
};

export async function adminBookings(filters: BookingFilters) {
    const page = Math.max(1, filters.page ?? 1);
    const [rows, counts, [{ total }]] = await Promise.all([
        selectBookings().where(bookingWhere(filters)).orderBy(desc(bookings.createdAt)).limit(BOOKINGS_PER_PAGE).offset((page - 1) * BOOKINGS_PER_PAGE),
        db.select({ status: bookings.status, n: count() }).from(bookings).groupBy(bookings.status),
        db.select({ total: count() }).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).where(bookingWhere(filters)),
    ]);
    return { rows, total, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Partial<Record<BookingStatus, number>> };
}

export const exportBookings = (filters: BookingFilters) => selectBookings().where(bookingWhere(filters)).orderBy(desc(bookings.createdAt)).limit(10_000);

export async function getAdminBooking(id: string) {
    const [booking] = await db
        .select({ ...summary, notes: bookings.notes, adminNote: bookings.adminNote, userId: bookings.userId })
        .from(bookings)
        .innerJoin(trips, eq(trips.id, bookings.tripId))
        .innerJoin(departures, eq(departures.id, bookings.departureId))
        .where(eq(bookings.id, id));
    return booking ?? null;
}

export const setAdminNote = (id: string, adminNote: string) => db.update(bookings).set({ adminNote }).where(eq(bookings.id, id));

export const pendingBookings = (limit = 6) => selectBookings().where(eq(bookings.status, "pending")).orderBy(asc(bookings.createdAt)).limit(limit);
export const pendingCount = async () => (await db.select({ n: count() }).from(bookings).where(eq(bookings.status, "pending")))[0].n;

/* ---------------- Departures ---------------- */

const departureFields = {
    id: departures.id, startDate: departures.startDate, capacity: departures.capacity, seatsBooked: departures.seatsBooked, status: departures.status, priceOverride: departures.priceOverride,
    tripId: trips.id, tripTitle: trips.title, slug: trips.slug, city: trips.city, imageUrl: trips.imageUrl, durationDays: trips.durationDays, basePrice: trips.pricePerPerson,
};

export const adminDepartures = (filters: { tripId?: string; when?: "upcoming" | "past" }) =>
    db
        .select(departureFields)
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(and(filters.tripId ? eq(departures.tripId, filters.tripId) : undefined, filters.when === "past" ? lte(departures.startDate, today()) : gt(departures.startDate, today())))
        .orderBy(filters.when === "past" ? desc(departures.startDate) : asc(departures.startDate), asc(trips.title))
        .limit(200);

export async function getDeparture(id: string) {
    const [row] = await db.select(departureFields).from(departures).innerJoin(trips, eq(trips.id, departures.tripId)).where(eq(departures.id, id));
    if (!row) return null;
    return { departure: row, passengers: await selectBookings().where(eq(bookings.departureId, id)).orderBy(asc(bookings.createdAt)) };
}

export async function createDeparture(input: { tripId: string; startDate: string; capacity: number; priceOverride: number | null }) {
    if (input.startDate <= today()) throw new AppError("Pick a date in the future.");
    try {
        await db.insert(departures).values(input);
    } catch (error) {
        if (isUniqueViolation(error)) throw new AppError("This trip already has a departure on that date.", 409);
        throw error;
    }
}

export async function updateDeparture(id: string, input: Pick<Departure, "capacity" | "priceOverride"> & { status: "open" | "closed" }) {
    const [updated] = await db
        .update(departures)
        .set(input)
        .where(and(eq(departures.id, id), lte(departures.seatsBooked, input.capacity), inArray(departures.status, ["open", "closed"])))
        .returning({ id: departures.id });
    if (!updated) throw new AppError("Capacity can't be lower than the seats already booked, and cancelled departures can't be changed.", 409);
}

/** Cancels a departure and every active booking on it, all together or not at all. */
export const cancelDeparture = (id: string, actorId: string) =>
    db.transaction(async (tx) => {
        const [d] = await tx.update(departures).set({ status: "cancelled" }).where(and(eq(departures.id, id), inArray(departures.status, ["open", "closed"]), gt(departures.startDate, today()))).returning();
        if (!d) throw new AppError("Only upcoming departures can be cancelled.", 409);
        const active = await tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.departureId, id), inArray(bookings.status, ["pending", "confirmed"])));
        for (const b of active) await transition(tx, b.id, "cancelled", actorId, "Departure cancelled by TravelSphere");
        return active.length;
    });

/** Trips and dates that can be picked for a phone booking. */
export const openDepartures = () =>
    db
        .select({ ...departureFields, state: trips.state })
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(and(eq(departures.status, "open"), gt(departures.startDate, today()), sql`${departures.seatsBooked} < ${departures.capacity}`, eq(trips.status, "published")))
        .orderBy(asc(trips.title), asc(departures.startDate));

/* ---------------- Reviews ---------------- */

export async function addReview(reference: string, userId: string, input: { rating: number; comment: string }) {
    const booking = await getOwnBooking(reference, userId);
    if (!booking) throw new AppError("Booking not found.", 404);
    if (booking.status !== "completed") throw new AppError("You can review a trip once it is completed.", 409);
    try {
        await db.insert(reviews).values({ ...input, bookingId: booking.id, userId, tripId: booking.tripId });
    } catch (error) {
        if (isUniqueViolation(error)) throw new AppError("You have already reviewed this trip.", 409);
        throw error;
    }
}

export const adminReviews = () =>
    db
        .select({ id: reviews.id, rating: reviews.rating, comment: reviews.comment, hidden: reviews.hidden, createdAt: reviews.createdAt, author: users.name, trip: trips.title, slug: trips.slug, reference: bookings.reference })
        .from(reviews)
        .innerJoin(users, eq(users.id, reviews.userId))
        .innerJoin(trips, eq(trips.id, reviews.tripId))
        .innerJoin(bookings, eq(bookings.id, reviews.bookingId))
        .orderBy(desc(reviews.createdAt))
        .limit(200);

export const setReviewHidden = (id: string, hidden: boolean) => db.update(reviews).set({ hidden }).where(eq(reviews.id, id));
