import { relations, sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["traveller", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "suspended"]);
export const tripStatus = pgEnum("trip_status", ["draft", "published", "archived"]);
export const departureStatus = pgEnum("departure_status", ["open", "closed", "cancelled"]);
export const bookingStatus = pgEnum("booking_status", ["pending", "confirmed", "completed", "cancelled"]);
export const bookingSource = pgEnum("booking_source", ["website", "phone"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

export const users = pgTable("users", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Always stored lower-case. */
    email: text("email").notNull().unique(),
    phone: text("phone"),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull().default("traveller"),
    status: userStatus("status").notNull().default("active"),
    createdAt: createdAt(),
});

export const sessions = pgTable(
    "sessions",
    {
        /** SHA-256 of the cookie token, so a leaked table cannot be used to sign in. */
        id: text("id").primaryKey(),
        userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        userAgent: text("user_agent"),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        createdAt: createdAt(),
    },
    (t) => [index("sessions_user_idx").on(t.userId)]
);

export const trips = pgTable(
    "trips",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        slug: text("slug").notNull().unique(),
        title: text("title").notNull(),
        description: text("description").notNull().default(""),
        city: text("city").notNull(),
        state: text("state").notNull(),
        style: text("style").notNull(),
        groupType: text("group_type").notNull(),
        budget: text("budget").notNull(),
        /** Whole rupees, per person. */
        pricePerPerson: integer("price_per_person").notNull(),
        imageUrl: text("image_url").notNull(),
        interests: text("interests").array().notNull().default(sql`'{}'::text[]`),
        inclusions: text("inclusions").array().notNull().default(sql`'{}'::text[]`),
        exclusions: text("exclusions").array().notNull().default(sql`'{}'::text[]`),
        bestTime: text("best_time").notNull().default(""),
        weather: text("weather").array().notNull().default(sql`'{}'::text[]`),
        /** Kept in step with itinerary_days by saveTrip(). */
        durationDays: integer("duration_days").notNull().default(1),
        featured: boolean("featured").notNull().default(false),
        status: tripStatus("status").notNull().default("draft"),
        createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
        createdAt: createdAt(),
        updatedAt: updatedAt(),
    },
    (t) => [index("trips_status_state_idx").on(t.status, t.state), check("trips_price_positive", sql`${t.pricePerPerson} > 0`)]
);

export type Activity = { time: string; description: string };

export const itineraryDays = pgTable(
    "itinerary_days",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
        dayNumber: integer("day_number").notNull(),
        location: text("location").notNull(),
        activities: jsonb("activities").$type<Activity[]>().notNull().default([]),
    },
    (t) => [uniqueIndex("itinerary_trip_day_unq").on(t.tripId, t.dayNumber)]
);

/** One scheduled run of a trip. Seats are held here, and the database refuses to oversell them. */
export const departures = pgTable(
    "departures",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
        startDate: date("start_date", { mode: "string" }).notNull(),
        capacity: integer("capacity").notNull(),
        seatsBooked: integer("seats_booked").notNull().default(0),
        /** Replaces the trip price for this date only (festival weeks, off season). */
        priceOverride: integer("price_override"),
        status: departureStatus("status").notNull().default("open"),
        createdAt: createdAt(),
    },
    (t) => [
        uniqueIndex("departures_trip_date_unq").on(t.tripId, t.startDate),
        index("departures_date_idx").on(t.startDate),
        check("departures_seats_valid", sql`${t.seatsBooked} >= 0 and ${t.seatsBooked} <= ${t.capacity}`),
        check("departures_price_positive", sql`${t.priceOverride} is null or ${t.priceOverride} > 0`),
    ]
);

export const bookings = pgTable(
    "bookings",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        reference: text("reference").notNull().unique(),
        /** Null for bookings taken over the phone. */
        userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
        tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "restrict" }),
        departureId: uuid("departure_id").notNull().references(() => departures.id, { onDelete: "restrict" }),
        contactName: text("contact_name").notNull(),
        contactEmail: text("contact_email"),
        contactPhone: text("contact_phone").notNull(),
        travellers: integer("travellers").notNull(),
        /** Price is copied at booking time so later price changes never alter an existing booking. */
        unitPrice: integer("unit_price").notNull(),
        totalAmount: integer("total_amount").notNull(),
        status: bookingStatus("status").notNull().default("pending"),
        source: bookingSource("source").notNull().default("website"),
        notes: text("notes").notNull().default(""),
        adminNote: text("admin_note").notNull().default(""),
        createdAt: createdAt(),
        updatedAt: updatedAt(),
    },
    (t) => [
        index("bookings_status_created_idx").on(t.status, t.createdAt),
        index("bookings_user_idx").on(t.userId),
        index("bookings_departure_idx").on(t.departureId),
        // Stops a double click or a retry from creating the same booking twice
        uniqueIndex("bookings_one_active_per_departure").on(t.userId, t.departureId).where(sql`${t.status} in ('pending', 'confirmed')`),
        check("bookings_travellers_valid", sql`${t.travellers} between 1 and 20`),
    ]
);

/** Who changed a booking, when, and why. Rows are only ever added. */
export const bookingEvents = pgTable(
    "booking_events",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
        actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
        status: bookingStatus("status").notNull(),
        note: text("note").notNull().default(""),
        createdAt: createdAt(),
    },
    (t) => [index("booking_events_booking_idx").on(t.bookingId)]
);

export const wishlists = pgTable(
    "wishlists",
    {
        userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
        createdAt: createdAt(),
    },
    (t) => [primaryKey({ columns: [t.userId, t.tripId] })]
);

export const reviews = pgTable(
    "reviews",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        /** One review per completed booking, so every review comes from a real trip. */
        bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
        userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
        rating: integer("rating").notNull(),
        comment: text("comment").notNull(),
        hidden: boolean("hidden").notNull().default(false),
        createdAt: createdAt(),
    },
    (t) => [index("reviews_trip_idx").on(t.tripId), check("reviews_rating_valid", sql`${t.rating} between 1 and 5`)]
);

export const tripsRelations = relations(trips, ({ many }) => ({ days: many(itineraryDays), departures: many(departures) }));
export const itineraryRelations = relations(itineraryDays, ({ one }) => ({ trip: one(trips, { fields: [itineraryDays.tripId], references: [trips.id] }) }));
export const departuresRelations = relations(departures, ({ one }) => ({ trip: one(trips, { fields: [departures.tripId], references: [trips.id] }) }));

export type User = typeof users.$inferSelect;
export type Trip = typeof trips.$inferSelect;
export type ItineraryDay = typeof itineraryDays.$inferSelect;
export type Departure = typeof departures.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type BookingStatus = Booking["status"];
