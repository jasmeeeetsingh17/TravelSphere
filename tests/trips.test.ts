import { beforeAll, describe, expect, it } from "vitest";
import { type User } from "~/db/schema";
import { today } from "~/lib/format";
import type { TripInput } from "~/lib/validation";
import { createBooking, setBookingStatus } from "~/server/bookings.server";
import { analytics, dashboardStats } from "~/server/reports.server";
import { departureBoard, getTripForEdit, getTripPage, listTrips, saveTrip } from "~/server/trips.server";
import { contact, makeDeparture, makeTrip, makeUser } from "./helpers";

let admin: User;
beforeAll(async () => {
    admin = await makeUser("admin");
    const goa = await makeTrip({ slug: "goa", title: "Goa 100% beach", state: "Goa", style: "Relaxed", pricePerPerson: 5_000, durationDays: 3, interests: ["Nightlife"] });
    const leh = await makeTrip({ slug: "leh", title: "Leh passes", pricePerPerson: 20_000, durationDays: 7 });
    await makeTrip({ slug: "secret", title: "Secret draft", status: "draft" });
    await makeDeparture(goa.id, { startDate: today(40), priceOverride: 4_000 });
    await makeDeparture(goa.id, { startDate: today(10), capacity: 2, seatsBooked: 2 }); // sold out
    const d = await makeDeparture(leh.id, { startDate: today(20) });
    const b = await createBooking({ ...contact, departureId: d.id, travellers: 2, userId: null, actorId: admin.id });
    await createBooking({ ...contact, departureId: d.id, travellers: 1, userId: null, actorId: admin.id });
    await setBookingStatus(b.id, "confirmed", admin.id);
});

const slugs = async (f: Parameters<typeof listTrips>[0]) => (await listTrips(f)).trips.map((t) => t.slug);

describe("trip search", () => {
    it("shows published trips with the lowest price and next date you can book", async () => {
        const { trips, total } = await listTrips();
        expect(total).toBe(2);
        expect(trips.find((t) => t.slug === "goa")).toMatchObject({ fromPrice: 4_000, nextDeparture: today(40), reviewCount: 0, rating: null });
    });

    it("filters and sorts", async () => {
        expect(await slugs({ q: "nightlife" })).toEqual(["goa"]);
        expect(await slugs({ q: "100%" })).toEqual(["goa"]);
        expect(await slugs({ q: "%" })).toEqual(["goa"]);
        expect(await slugs({ maxPrice: 4_000 })).toEqual(["goa"]);
        expect(await slugs({ length: "long" })).toEqual(["leh"]);
        expect(await slugs({ sort: "soonest" })).toEqual(["leh", "goa"]);
        expect(await slugs({ sort: "priceHigh" })).toEqual(["leh", "goa"]);
        expect(await slugs({ month: today(40).slice(0, 7), state: "Goa" })).toEqual(["goa"]);
        expect(await slugs({ month: "2001-01" })).toEqual([]);
    });

    it("keeps drafts private and leaves sold-out dates off the board", async () => {
        expect(await getTripPage("secret", null)).toBeNull();
        expect(await getTripPage("secret", { id: admin.id, role: "admin" })).not.toBeNull();
        expect((await departureBoard()).map((d) => [d.slug, d.seatsLeft])).toEqual([["leh", 3], ["goa", 6]]);
    });
});

describe("saving trips", () => {
    const input: TripInput = {
        title: "New trip", description: "A long enough description.", city: "Puri", state: "Odisha", style: "Relaxed", groupType: "Family", budget: "Budget", pricePerPerson: 9_000, imageUrl: "/assets/images/1.jpg",
        interests: [], inclusions: [], exclusions: [], weather: [], bestTime: "", featured: false,
        days: [{ location: "Puri", activities: [{ time: "", description: "Beach" }] }, { location: "Konark", activities: [] }],
    };

    it("creates a draft, replaces the itinerary on edit, and keeps slugs unique", async () => {
        const id = await saveTrip(input, { adminId: admin.id });
        expect(await getTripForEdit(id)).toMatchObject({ slug: "new-trip", status: "draft", durationDays: 2 });
        await saveTrip({ ...input, title: "Renamed", days: input.days.slice(1) }, { id, adminId: admin.id });
        const edited = (await getTripForEdit(id))!;
        expect(edited).toMatchObject({ slug: "new-trip", title: "Renamed", durationDays: 1 });
        expect(edited.days.map((d) => [d.dayNumber, d.location])).toEqual([[1, "Konark"]]);
        const again = await getTripForEdit(await saveTrip(input, { adminId: admin.id }));
        expect(again!.slug).toMatch(/^new-trip-/);
    });
});

describe("reports", () => {
    it("counts money only for confirmed bookings", async () => {
        const { now } = await dashboardStats();
        expect(now).toEqual({ revenue: 40_000, people: 2, bookings: 2 });
        const a = await analytics(6);
        expect(a.monthly).toHaveLength(6);
        expect(a.monthly.at(-1)).toMatchObject({ month: today().slice(0, 7), revenue: 40_000, bookings: 2 });
        expect(a.customers).toEqual({ total: 1, repeat: 1 });
    });
});
