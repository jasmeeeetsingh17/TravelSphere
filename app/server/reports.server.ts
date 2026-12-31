/** Numbers for the admin dashboard and analytics. PostgreSQL does the counting; nothing is estimated. */
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, lt, lte, ne, or, sql } from "drizzle-orm";
import { db } from "~/db/client.server";
import { bookings, departures, sessions, trips, users, type User } from "~/db/schema";
import { addDays, today } from "~/lib/format";
import { AppError } from "./errors.server";

/** Money counts once a booking is confirmed, and stays counted after the trip is completed. */
const earning = inArray(bookings.status, ["confirmed", "completed"]);
const revenue = sql<number>`coalesce(sum(${bookings.totalAmount}) filter (where ${earning}), 0)`.mapWith(Number);
const people = sql<number>`coalesce(sum(${bookings.travellers}) filter (where ${earning}), 0)`.mapWith(Number);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export async function dashboardStats() {
    const period = (from: Date, to: Date) => db.select({ revenue, people, bookings: count() }).from(bookings).where(and(gte(bookings.createdAt, from), lt(bookings.createdAt, to)));
    const [[now], [before], [seats]] = await Promise.all([
        period(daysAgo(30), new Date()),
        period(daysAgo(60), daysAgo(30)),
        db
            .select({ capacity: sql<number>`coalesce(sum(${departures.capacity}), 0)`.mapWith(Number), booked: sql<number>`coalesce(sum(${departures.seatsBooked}), 0)`.mapWith(Number) })
            .from(departures)
            .where(and(gt(departures.startDate, today()), lte(departures.startDate, addDays(today(), 60)), ne(departures.status, "cancelled"))),
    ]);
    return { now, before, seats };
}

/** One row per month, including months with no bookings. */
export async function monthlyRevenue(months: number) {
    const month = sql<string>`to_char(${bookings.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM')`;
    const keys = monthKeys(months);
    const rows = await db.select({ month, revenue, bookings: count() }).from(bookings).where(gte(month, keys[0])).groupBy(month);
    const byMonth = new Map(rows.map((r) => [r.month, r]));
    return keys.map((k) => ({ month: k, revenue: byMonth.get(k)?.revenue ?? 0, bookings: byMonth.get(k)?.bookings ?? 0 }));
}

const monthKeys = (n: number) => {
    const [y, m] = today().split("-").map(Number);
    return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
};

export async function analytics(months: number) {
    const from = new Date(`${monthKeys(months)[0]}-01T00:00:00+05:30`);
    const since = gte(bookings.createdAt, from);
    const grouped = (column: typeof trips.state | typeof trips.style) =>
        db.select({ label: column, revenue, people }).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).where(since).groupBy(column).orderBy(desc(revenue)).limit(8);

    const [monthly, byState, byStyle, byTrip, statuses, [customers]] = await Promise.all([
        monthlyRevenue(months),
        grouped(trips.state),
        grouped(trips.style),
        db.select({ id: trips.id, title: trips.title, revenue, people, bookings: count() }).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).where(since).groupBy(trips.id, trips.title).orderBy(desc(revenue)).limit(8),
        db.select({ status: bookings.status, n: count() }).from(bookings).where(since).groupBy(bookings.status),
        // People are matched by phone number, so phone and website bookings by one person count once
        db
            .select({ total: sql<number>`count(*)`.mapWith(Number), repeat: sql<number>`count(*) filter (where n > 1)`.mapWith(Number) })
            .from(db.select({ n: count().as("n") }).from(bookings).where(and(since, ne(bookings.status, "cancelled"))).groupBy(bookings.contactPhone).as("c")),
    ]);
    return { monthly, byState, byStyle, byTrip, statuses: Object.fromEntries(statuses.map((s) => [s.status, s.n])) as Partial<Record<string, number>>, customers };
}

/** Upcoming departures that still have many seats to sell, soonest first. */
export const departuresToWatch = (limit = 6) =>
    db
        .select({ id: departures.id, startDate: departures.startDate, capacity: departures.capacity, seatsBooked: departures.seatsBooked, tripTitle: trips.title })
        .from(departures)
        .innerJoin(trips, eq(trips.id, departures.tripId))
        .where(and(eq(departures.status, "open"), gt(departures.startDate, today()), sql`${departures.seatsBooked} * 2 < ${departures.capacity}`))
        .orderBy(asc(departures.startDate))
        .limit(limit);

/* ---------------- People ---------------- */

export function listUsers(filters: { q?: string; role?: User["role"] }) {
    const like = filters.q ? `%${filters.q.replace(/[\\%_]/g, "\\$&")}%` : null;
    return db
        .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role, status: users.status, createdAt: users.createdAt, bookings: sql<number>`count(${bookings.id})`.mapWith(Number), spent: revenue })
        .from(users)
        .leftJoin(bookings, eq(bookings.userId, users.id))
        .where(and(filters.role ? eq(users.role, filters.role) : undefined, like ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.phone, like)) : undefined))
        .groupBy(users.id)
        .orderBy(desc(users.createdAt), asc(users.name))
        .limit(300);
}

export async function updateUser(id: string, change: Partial<Pick<User, "role" | "status">>, adminId: string) {
    // Also guarantees that at least one active admin always remains
    if (id === adminId) throw new AppError("You can't change your own access. Ask another admin.");
    const updated = await db.update(users).set(change).where(eq(users.id, id)).returning({ id: users.id });
    if (!updated.length) throw new AppError("This person no longer has an account.", 404);
    if (change.status === "suspended") await db.delete(sessions).where(eq(sessions.userId, id));
}
