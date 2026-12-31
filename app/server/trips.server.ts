/** Trips and their itineraries. */
import { and, asc, avg, count, desc, eq, exists, gt, gte, ilike, inArray, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "~/db/client.server";
import { bookings, departures, itineraryDays, reviews, trips, users, wishlists, type Trip } from "~/db/schema";
import { TRIP_LENGTHS, type TripLength } from "~/constants";
import { today } from "~/lib/format";
import type { TripInput } from "~/lib/validation";
import { AppError, isUniqueViolation } from "./errors.server";

/** A trip as shown on a card. */
export type TripCardData = Pick<Trip, "id" | "slug" | "title" | "city" | "state" | "style" | "groupType" | "budget" | "imageUrl" | "durationDays" | "featured"> & {
    fromPrice: number;
    rating: number | null;
    reviewCount: number;
    nextDeparture: string | null;
};

export const SORTS = { recommended: "Recommended", soonest: "Leaving soonest", priceLow: "Price: low to high", priceHigh: "Price: high to low", shortest: "Shortest first", rating: "Highest rated" } as const;
export type Sort = keyof typeof SORTS;

export type TripFilters = { q?: string; state?: string; style?: string; group?: string; month?: string; maxPrice?: number; length?: TripLength; sort?: Sort; page?: number };
export const PAGE_SIZE = 9;

/** Dates people can still book: open, in the future, with seats left. */
const bookable = () => and(eq(departures.status, "open"), gt(departures.startDate, today()), lt(departures.seatsBooked, departures.capacity));

const LENGTH_RANGE: Record<keyof typeof TRIP_LENGTHS, [number, number]> = { short: [1, 3], mid: [4, 5], long: [6, 99] };
const likeText = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export async function listTrips(filters: TripFilters = {}, options: { ids?: string[]; featured?: boolean; limit?: number } = {}) {
    const ratings = db
        .select({ tripId: reviews.tripId, rating: avg(reviews.rating).mapWith(Number).as("rating"), reviewCount: count().as("review_count") })
        .from(reviews)
        .where(eq(reviews.hidden, false))
        .groupBy(reviews.tripId)
        .as("ratings");
    const next = db
        .select({
            tripId: departures.tripId,
            date: sql<string>`min(${departures.startDate})::text`.as("next_date"),
            price: sql<number>`min(coalesce(${departures.priceOverride}, ${trips.pricePerPerson}))`.as("next_price"),
        })
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(bookable())
        .groupBy(departures.tripId)
        .as("next");

    const price = sql<number>`coalesce(${next.price}, ${trips.pricePerPerson})`.mapWith(Number);
    const where: (SQL | undefined)[] = [eq(trips.status, "published")];
    if (options.ids) where.push(inArray(trips.id, options.ids));
    if (options.featured) where.push(eq(trips.featured, true));
    if (filters.q) {
        const q = likeText(filters.q);
        where.push(or(ilike(trips.title, q), ilike(trips.city, q), ilike(trips.state, q), ilike(trips.style, q), sql`array_to_string(${trips.interests}, ' ') ilike ${q}`));
    }
    if (filters.state) where.push(eq(trips.state, filters.state));
    if (filters.style) where.push(eq(trips.style, filters.style));
    if (filters.group) where.push(eq(trips.groupType, filters.group));
    if (filters.maxPrice) where.push(lte(price, filters.maxPrice));
    if (filters.length) {
        const [min, max] = LENGTH_RANGE[filters.length];
        where.push(gte(trips.durationDays, min), lte(trips.durationDays, max));
    }
    if (filters.month) {
        where.push(
            exists(
                db.select({ one: sql`1` }).from(departures).where(and(eq(departures.tripId, trips.id), bookable(), sql`to_char(${departures.startDate}, 'YYYY-MM') = ${filters.month}`))
            )
        );
    }

    const order: Record<Sort, SQL[]> = {
        recommended: [desc(trips.featured), sql`${ratings.rating} desc nulls last`],
        soonest: [sql`${next.date} asc nulls last`],
        priceLow: [asc(price)],
        priceHigh: [desc(price)],
        shortest: [asc(trips.durationDays)],
        rating: [sql`${ratings.rating} desc nulls last`],
    };
    const limit = options.limit ?? PAGE_SIZE;
    const page = Math.max(1, filters.page ?? 1);

    const rows = await db
        .select({
            id: trips.id, slug: trips.slug, title: trips.title, city: trips.city, state: trips.state, style: trips.style, groupType: trips.groupType,
            budget: trips.budget, imageUrl: trips.imageUrl, durationDays: trips.durationDays, featured: trips.featured,
            fromPrice: price, rating: ratings.rating, reviewCount: sql<number>`coalesce(${ratings.reviewCount}, 0)`.mapWith(Number), nextDeparture: next.date,
            total: sql<number>`count(*) over()`.mapWith(Number),
        })
        .from(trips)
        .leftJoin(ratings, eq(ratings.tripId, trips.id))
        .leftJoin(next, eq(next.tripId, trips.id))
        .where(and(...where))
        .orderBy(...order[filters.sort ?? "recommended"], asc(trips.title))
        .limit(limit)
        .offset((page - 1) * limit);

    return { trips: rows.map(({ total, ...t }): TripCardData => t), total: rows[0]?.total ?? 0 };
}

/** States with published trips, for the filter and the destinations grid. */
export const listStates = () =>
    db
        .select({ state: trips.state, trips: count(), imageUrl: sql<string>`min(${trips.imageUrl})` })
        .from(trips)
        .where(eq(trips.status, "published"))
        .groupBy(trips.state)
        .orderBy(desc(count()), asc(trips.state));

/** The next departures across all trips: the board on the home page. */
export const departureBoard = (limit = 7) =>
    db
        .select({
            id: departures.id, startDate: departures.startDate, seatsLeft: sql<number>`${departures.capacity} - ${departures.seatsBooked}`.mapWith(Number),
            price: sql<number>`coalesce(${departures.priceOverride}, ${trips.pricePerPerson})`.mapWith(Number),
            title: trips.title, slug: trips.slug, city: trips.city, state: trips.state, durationDays: trips.durationDays, imageUrl: trips.imageUrl,
        })
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(and(bookable(), eq(trips.status, "published")))
        .orderBy(asc(departures.startDate), asc(trips.title))
        .limit(limit);

/** Everything on a public trip page. Staff can also preview drafts. */
export async function getTripPage(slug: string, viewer: { id: string; role: string } | null) {
    const [trip] = await db.select().from(trips).where(eq(trips.slug, slug)).limit(1);
    if (!trip || (trip.status !== "published" && viewer?.role !== "admin")) return null;

    const [days, dates, tripReviews, saved, similar] = await Promise.all([
        db.select().from(itineraryDays).where(eq(itineraryDays.tripId, trip.id)).orderBy(asc(itineraryDays.dayNumber)),
        db
            .select({ id: departures.id, startDate: departures.startDate, capacity: departures.capacity, seatsBooked: departures.seatsBooked, priceOverride: departures.priceOverride })
            .from(departures)
            .where(and(eq(departures.tripId, trip.id), eq(departures.status, "open"), gt(departures.startDate, today())))
            .orderBy(asc(departures.startDate))
            .limit(12),
        db
            .select({ id: reviews.id, rating: reviews.rating, comment: reviews.comment, createdAt: reviews.createdAt, author: users.name })
            .from(reviews)
            .innerJoin(users, eq(users.id, reviews.userId))
            .where(and(eq(reviews.tripId, trip.id), eq(reviews.hidden, false)))
            .orderBy(desc(reviews.createdAt)),
        viewer ? isSaved(viewer.id, trip.id) : false,
        db
            .select({ id: trips.id })
            .from(trips)
            .where(and(eq(trips.status, "published"), ne(trips.id, trip.id), or(eq(trips.state, trip.state), eq(trips.style, trip.style))))
            .limit(3),
    ]);
    const { createdBy: _hidden, ...publicTrip } = trip;
    return {
        trip: publicTrip,
        days,
        departures: dates.map((d) => ({ id: d.id, startDate: d.startDate, seatsLeft: d.capacity - d.seatsBooked, price: d.priceOverride ?? trip.pricePerPerson })),
        reviews: tripReviews,
        saved,
        similar: similar.length ? (await listTrips({}, { ids: similar.map((s) => s.id) })).trips : [],
    };
}

/** Recent good reviews for the home page. */
export const recentReviews = (limit = 3) =>
    db
        .select({ id: reviews.id, rating: reviews.rating, comment: reviews.comment, author: users.name, trip: trips.title, slug: trips.slug })
        .from(reviews)
        .innerJoin(users, eq(users.id, reviews.userId))
        .innerJoin(trips, eq(trips.id, reviews.tripId))
        .where(and(eq(reviews.hidden, false), gte(reviews.rating, 4), eq(trips.status, "published")))
        .orderBy(desc(reviews.createdAt))
        .limit(limit);

/* ---------------- Saved trips ---------------- */

export const isSaved = async (userId: string, tripId: string) =>
    (await db.select({ id: wishlists.tripId }).from(wishlists).where(and(eq(wishlists.userId, userId), eq(wishlists.tripId, tripId)))).length > 0;

export const savedTripIds = async (userId: string) => (await db.select({ id: wishlists.tripId }).from(wishlists).where(eq(wishlists.userId, userId))).map((r) => r.id);

export async function setSaved(userId: string, tripId: string, saved: boolean) {
    if (saved) await db.insert(wishlists).values({ userId, tripId }).onConflictDoNothing();
    else await db.delete(wishlists).where(and(eq(wishlists.userId, userId), eq(wishlists.tripId, tripId)));
}

/* ---------------- Admin ---------------- */

export function adminTrips(filters: { q?: string; status?: Trip["status"] }) {
    const upcoming = db
        .select({ tripId: departures.tripId, dates: count().as("dates"), seats: sql<number>`sum(${departures.capacity})`.as("seats"), booked: sql<number>`sum(${departures.seatsBooked})`.as("booked") })
        .from(departures)
        .where(and(gt(departures.startDate, today()), ne(departures.status, "cancelled")))
        .groupBy(departures.tripId)
        .as("upcoming");
    const q = filters.q ? likeText(filters.q) : null;
    return db
        .select({
            id: trips.id, slug: trips.slug, title: trips.title, city: trips.city, state: trips.state, imageUrl: trips.imageUrl, status: trips.status, featured: trips.featured,
            durationDays: trips.durationDays, pricePerPerson: trips.pricePerPerson, updatedAt: trips.updatedAt,
            dates: sql<number>`coalesce(${upcoming.dates}, 0)`.mapWith(Number), seats: sql<number>`coalesce(${upcoming.seats}, 0)`.mapWith(Number), booked: sql<number>`coalesce(${upcoming.booked}, 0)`.mapWith(Number),
        })
        .from(trips)
        .leftJoin(upcoming, eq(upcoming.tripId, trips.id))
        .where(and(filters.status ? eq(trips.status, filters.status) : undefined, q ? or(ilike(trips.title, q), ilike(trips.city, q), ilike(trips.state, q)) : undefined))
        .orderBy(desc(trips.updatedAt), asc(trips.title));
}

export async function getTripForEdit(id: string) {
    const trip = await db.query.trips.findFirst({ where: eq(trips.id, id), with: { days: { orderBy: asc(itineraryDays.dayNumber) } } });
    return trip ?? null;
}

const slugify = (title: string) => title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "trip";

/** Creates or updates a trip and its whole itinerary together. Returns the trip id. */
export async function saveTrip(input: TripInput, by: { id?: string; adminId: string }): Promise<string> {
    const { days, ...fields } = input;
    const values = { ...fields, durationDays: days.length };

    const write = (slug: string) =>
        db.transaction(async (tx) => {
            let tripId = by.id;
            if (tripId) {
                // The slug stays the same on edit so shared links keep working
                const updated = await tx.update(trips).set(values).where(eq(trips.id, tripId)).returning({ id: trips.id });
                if (!updated.length) throw new AppError("This trip no longer exists.", 404);
                await tx.delete(itineraryDays).where(eq(itineraryDays.tripId, tripId));
            } else {
                [{ id: tripId }] = await tx.insert(trips).values({ ...values, slug, createdBy: by.adminId }).returning({ id: trips.id });
            }
            await tx.insert(itineraryDays).values(days.map((d, i) => ({ ...d, tripId: tripId!, dayNumber: i + 1 })));
            return tripId!;
        });

    const base = slugify(input.title);
    try {
        return await write(base);
    } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        return write(`${base}-${Date.now().toString(36).slice(-5)}`); // another trip already has this name
    }
}

export async function setTripStatus(id: string, status: Trip["status"]) {
    const updated = await db.update(trips).set({ status }).where(eq(trips.id, id)).returning({ id: trips.id });
    if (!updated.length) throw new AppError("This trip no longer exists.", 404);
}

/** Trips with bookings are part of the financial record, so they can only be archived. */
export async function deleteTrip(id: string) {
    const [used] = await db.select({ n: count() }).from(bookings).where(eq(bookings.tripId, id));
    if (used.n) throw new AppError("This trip has bookings, so it can't be deleted. Archive it instead to hide it from the website.", 409);
    await db.delete(trips).where(eq(trips.id, id));
}
