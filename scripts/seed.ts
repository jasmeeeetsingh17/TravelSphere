/**
 * Fills an empty database with a demo catalogue, travellers and a year of bookings.
 *
 *   npm run db:seed              only runs when the database is empty
 *   npm run db:seed -- --reset   deletes everything first
 *
 * Demo sign-ins (local use only):
 *   Admin      admin@travelsphere.test
 *   Traveller  asha@travelsphere.test
 * Both use DEMO_PASSWORD below, or SEED_PASSWORD when it is set.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../app/db/client.server";
import { bookingEvents, bookings, departures, itineraryDays, reviews, trips, users, wishlists, type BookingStatus } from "../app/db/schema";
import { tripSeeds } from "../app/db/seed-data";
import { GROUP_SIZE } from "../app/constants";
import { hashPassword } from "../app/server/auth.server";
import { newReference } from "../app/server/bookings.server";
import { addDays, today } from "../app/lib/format";

const DEMO_PASSWORD = "namaste-india";

const production = process.env.NODE_ENV === "production" || Boolean(process.env.DATABASE_URL && !/localhost|127\.0\.0\.1|memory:/.test(process.env.DATABASE_URL));
const password = process.env.SEED_PASSWORD || DEMO_PASSWORD;
const reset = process.argv.includes("--reset");

if (production && !process.env.SEED_PASSWORD) throw new Error("This is not a local database. Set SEED_PASSWORD so the demo admin does not get a public password.");
if (production && reset) throw new Error("Refusing to erase a database that is not local.");

const [existing] = await db.select({ n: sql<number>`count(*)::int` }).from(trips);
if (existing.n && !reset) {
    console.log("The database already has trips, so nothing was changed. Use --reset to start again.");
    process.exit(0);
}
if (reset) await db.execute(sql`truncate ${users}, ${trips}, ${bookings}, ${departures} restart identity cascade`);

/** Repeatable "random" numbers, so every seed gives the same demo. */
let state = 42;
const rand = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

const PEOPLE = ["Asha Menon", "Rohan Kapoor", "Priya Nair", "Kabir Singh", "Meera Iyer", "Arjun Reddy", "Neha Sharma", "Vikram Joshi", "Ananya Das", "Farhan Ali", "Ishita Bose", "Dev Patel"];
const passwordHash = await hashPassword(password);
const joined = new Date(`${addDays(today(), -400)}T06:00:00Z`);

/** Everything goes in together, or not at all. One transaction is also much faster. */
await db.transaction(async (db) => {
    const [admin] = await db.insert(users).values({ name: "TravelSphere Admin", email: "admin@travelsphere.test", passwordHash, role: "admin", createdAt: joined }).returning();
    const people = await db
        .insert(users)
        .values(PEOPLE.map((name, i) => ({ name, email: `${name.split(" ")[0].toLowerCase()}@travelsphere.test`, phone: `90000${String(10001 + i * 137).padStart(5, "0")}`, passwordHash, createdAt: new Date(joined.getTime() + i * 21 * 86_400_000) })))
        .returning();

    const STAY: Record<string, string> = { Budget: "Clean guesthouse or hostel stay", "Mid-range": "3-star hotel stay", Luxury: "5-star or heritage hotel stay", Premium: "Palace or signature hotel stay" };
    const FEATURED = new Set(["royal-rajasthan", "kerala-backwaters", "ladakh-high-passes", "varanasi-ghats", "meghalaya-clouds", "darjeeling-tea-trails"]);
    const TIMES = ["09:00 AM", "01:00 PM", "07:00 PM"];
    const REVIEWS: [number, string][] = [
        [5, "Everything ran on time and the guide knew every shortcut. The itinerary on the site matched what we did, day for day."],
        [5, "Small group, good hotels and no rushing between places. I would book with them again."],
        [4, "Lovely route and very helpful staff. The second day was a little long, so keep the evening free."],
        [4, "Good value for the price. Food was the highlight for us."],
        [5, "We travelled with my parents and the pace suited everyone. Pick-ups were always early."],
        [3, "Nice places, but one hotel was further from the centre than I expected."],
        [5, "The local host made this trip. We saw things we would never have found alone."],
    ];

    let reviewIndex = 0;
    for (const [i, s] of tripSeeds.entries()) {
        const size = GROUP_SIZE[s.group] ?? 1;
        const price = Math.round(Number(s.price.replace(/\D/g, "")) / size / 100) * 100; // catalogue prices are for the whole group
        const [trip] = await db
            .insert(trips)
            .values({
                slug: s.id, title: s.name, description: s.description, city: s.city, state: s.state, style: s.style, groupType: s.group, budget: s.budget, pricePerPerson: price,
                imageUrl: s.image, interests: s.interests, bestTime: s.bestTime, weather: s.weather, durationDays: s.days.length, featured: FEATURED.has(s.id), status: "published", createdBy: admin.id,
                inclusions: [STAY[s.budget], "Daily breakfast", "Local transfers in an air-conditioned vehicle", "English and Hindi speaking guide", "Entry tickets named in the itinerary"],
                exclusions: ["Flights and trains to the starting point", "Lunches and dinners unless listed", "Travel insurance", "Personal expenses and tips"],
            })
            .returning();
        await db.insert(itineraryDays).values(s.days.map(([location, acts], d) => ({ tripId: trip.id, dayNumber: d + 1, location, activities: acts.map((description, a) => ({ time: TIMES[a] ?? "", description })) })));

        // Four past dates for history, five upcoming ones to book
        const offsets = [-300, -210, -120, -45, 9, 24, 45, 73, 110].map((o) => o + ((i * 5) % 17));
        for (const offset of offsets) {
            const past = offset < 0;
            const startDate = addDays(today(), offset);
            const capacity = pick([10, 12, 14, 16]);
            const [dep] = await db.insert(departures).values({ tripId: trip.id, startDate, capacity, priceOverride: !past && rand() < 0.25 ? Math.round((price * 0.9) / 100) * 100 : null }).returning();

            const guests = [...people].sort(() => rand() - 0.5).slice(0, past ? between(2, 4) : offset < 40 ? between(1, 4) : between(0, 2));
            let seats = 0;
            for (const guest of guests) {
                const travellers = between(1, 4);
                const status: BookingStatus = rand() < 0.1 ? "cancelled" : past ? "completed" : rand() < 0.12 ? "pending" : "confirmed";
                if (status !== "cancelled" && seats + travellers > capacity) continue;
                if (status !== "cancelled") seats += travellers;
                const unitPrice = dep.priceOverride ?? price;
                const phoneCall = rand() < 0.2;
                // Upcoming trips were booked at any time in the last five months, past ones a few weeks before they left
                const bookedOn =
                    status === "pending" ? new Date(Date.now() - between(2, 60) * 3_600_000)
                    : past ? new Date(Date.parse(`${addDays(startDate, -between(12, 50))}T05:30:00Z`) + between(0, 9) * 3_600_000)
                    : new Date(Date.now() - between(3 * 24, 150 * 24) * 3_600_000);
                const [b] = await db
                    .insert(bookings)
                    .values({
                        reference: newReference(), userId: phoneCall ? null : guest.id, tripId: trip.id, departureId: dep.id, contactName: guest.name, contactEmail: guest.email, contactPhone: guest.phone!,
                        travellers, unitPrice, totalAmount: unitPrice * travellers, status, source: phoneCall ? "phone" : "website", createdAt: bookedOn, updatedAt: bookedOn,
                    })
                    .returning();
                const events: (typeof bookingEvents.$inferInsert)[] = [{ bookingId: b.id, actorId: phoneCall ? admin.id : guest.id, status: "pending", note: phoneCall ? "Taken over the phone" : "Requested on the website", createdAt: bookedOn }];
                const later = (h: number) => new Date(bookedOn.getTime() + h * 3_600_000);
                if (status === "confirmed" || status === "completed") events.push({ bookingId: b.id, actorId: admin.id, status: "confirmed", createdAt: later(5) });
                if (status === "completed") events.push({ bookingId: b.id, actorId: admin.id, status: "completed", createdAt: new Date(`${addDays(startDate, s.days.length)}T12:00:00Z`) });
                if (status === "cancelled") events.push({ bookingId: b.id, actorId: phoneCall ? admin.id : guest.id, status: "cancelled", createdAt: later(30) });
                await db.insert(bookingEvents).values(events);

                if (status === "completed" && !phoneCall && rand() < 0.6) {
                    const [rating, comment] = REVIEWS[reviewIndex++ % REVIEWS.length];
                    await db.insert(reviews).values({ bookingId: b.id, userId: guest.id, tripId: trip.id, rating, comment, createdAt: new Date(`${addDays(startDate, s.days.length + 3)}T12:00:00Z`) });
                }
            }
            if (seats) await db.update(departures).set({ seatsBooked: seats }).where(eq(departures.id, dep.id));
        }
    }

    const asha = people[0];
    const saved = await db.select({ id: trips.id }).from(trips).where(inArray(trips.slug, ["ladakh-high-passes", "andaman-islands", "hampi-ruins"]));
    await db.insert(wishlists).values(saved.map((t) => ({ userId: asha.id, tripId: t.id })));
});

const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(bookings);
console.log(`Seeded ${tripSeeds.length} trips, ${tripSeeds.length * 9} departures, ${PEOPLE.length} travellers and ${n.n} bookings.`);
console.log("Demo sign-ins are listed at the top of scripts/seed.ts.");
process.exit(0);
