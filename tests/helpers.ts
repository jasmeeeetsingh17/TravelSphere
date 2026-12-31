import { db } from "~/db/client.server";
import { departures, trips } from "~/db/schema";
import { today } from "~/lib/format";
import { registerUser } from "~/server/auth.server";

let n = 0;
export const makeUser = (role: "traveller" | "admin" = "traveller") => registerUser({ name: `Person ${++n}`, email: `person${n}@example.test`, password: "correct horse", role });

export async function makeTrip(over: Partial<typeof trips.$inferInsert> = {}) {
    const [trip] = await db
        .insert(trips)
        .values({ slug: `trip-${++n}`, title: `Trip ${n}`, city: "Leh", state: "Ladakh", style: "Adventure", groupType: "Friends", budget: "Budget", pricePerPerson: 10_000, imageUrl: "/assets/images/1.jpg", status: "published", ...over })
        .returning();
    return trip;
}

export async function makeDeparture(tripId: string, over: Partial<typeof departures.$inferInsert> = {}) {
    const [d] = await db.insert(departures).values({ tripId, startDate: today(30 + ++n), capacity: 6, ...over }).returning();
    return d;
}

export const contact = { contactName: "Test Person", contactEmail: "t@example.test", contactPhone: "9000012345", notes: "" };
