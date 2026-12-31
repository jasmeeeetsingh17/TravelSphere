/** Every form is checked with these schemas on the server before anything reaches the database. */
import { z } from "zod";
import { budgetOptions, groupTypes, indianStates, travelStyles } from "~/constants";

export const MAX_TRAVELLERS = 20;

const line = (label: string, min: number, max: number) =>
    z.string({ error: `${label} is required.` }).trim().min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`).max(max, `${label} must be ${max} characters or fewer.`);

const email = z.string({ error: "Enter your email address." }).trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address."));
const phone = z.string({ error: "Enter a phone number." }).transform((v) => v.replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\+?\d{10,13}$/, "Enter a valid phone number with at least 10 digits."));
const newPassword = z.string({ error: "Choose a password." }).min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer.");
const day = z.string({ error: "Pick a date." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.").refine((v) => !Number.isNaN(Date.parse(v)), "Pick a valid date.");
const travellers = z.coerce.number({ error: "Enter the number of travellers." }).int().min(1, "At least 1 traveller.").max(MAX_TRAVELLERS, `Up to ${MAX_TRAVELLERS} travellers per booking.`);
const rupees = (label: string) => z.coerce.number({ error: `Enter ${label}.` }).int("Use whole rupees.").min(1, `Enter ${label}.`).max(10_000_000, "That amount is too large.");
/** An empty text box means "not set". */
const blank = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" || v == null ? null : v), schema.nullable());

export const registerSchema = z.object({ name: line("Name", 2, 80), email, password: newPassword });
export const loginSchema = z.object({ email, password: z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(128) });
export const profileSchema = z.object({ name: line("Name", 2, 80), phone: blank(phone) });
export const passwordSchema = z.object({ current: z.string().min(1, "Enter your current password.").max(128), password: newPassword });

export const bookingSchema = z.object({
    departureId: z.uuid("Pick a departure date."),
    travellers,
    contactName: line("Name", 2, 80),
    contactEmail: email,
    contactPhone: phone,
    notes: z.string().trim().max(500, "Keep notes under 500 characters.").default(""),
});
/** Phone bookings are typed in by staff, who may not have the caller's email. */
export const phoneBookingSchema = bookingSchema.extend({ contactEmail: blank(email), confirmed: z.preprocess((v) => v === "on" || v === true, z.boolean()) });

export const reviewSchema = z.object({ rating: z.coerce.number({ error: "Pick a star rating." }).int().min(1, "Pick a star rating.").max(5), comment: line("Review", 10, 1000) });

export const departureSchema = z.object({
    tripId: z.uuid("Pick a trip."),
    startDate: day,
    capacity: z.coerce.number({ error: "Enter the number of seats." }).int().min(1, "At least 1 seat.").max(200, "Up to 200 seats."),
    priceOverride: blank(rupees("a price")),
});
export const departureEditSchema = departureSchema.pick({ capacity: true, priceOverride: true }).extend({ status: z.enum(["open", "closed"]) });

const list = (max: number) => z.array(z.string().trim().max(200)).max(max).transform((v) => v.filter(Boolean));

export const tripSchema = z.object({
    title: line("Title", 3, 120),
    description: line("Description", 20, 2000),
    city: line("City", 2, 80),
    state: z.enum(indianStates as [string, ...string[]], { error: "Pick a state." }),
    style: z.enum(travelStyles as [string, ...string[]], { error: "Pick a travel style." }),
    groupType: z.enum(groupTypes as [string, ...string[]], { error: "Pick who it suits." }),
    budget: z.enum(budgetOptions as [string, ...string[]], { error: "Pick a budget level." }),
    pricePerPerson: rupees("a price per person"),
    imageUrl: z.string().trim().max(500).refine((v) => v.startsWith("/assets/") || v.startsWith("https://"), "Pick a picture, or paste an https:// link."),
    interests: list(12),
    inclusions: list(20),
    exclusions: list(20),
    weather: list(8),
    bestTime: z.string().trim().max(200).default(""),
    featured: z.boolean().default(false),
    days: z
        .array(
            z.object({
                location: line("Place", 1, 120),
                activities: z.array(z.object({ time: z.string().trim().max(20), description: z.string().trim().max(300) })).max(12).transform((v) => v.filter((a) => a.description)),
            })
        )
        .min(1, "Add at least one day to the itinerary.")
        .max(30, "Up to 30 days."),
});
export type TripInput = z.infer<typeof tripSchema>;

export type FieldErrors = Record<string, string>;

/** Checks form data or JSON. Gives back clean data, or one message per field. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): { ok: true; data: z.infer<T> } | { ok: false; errors: FieldErrors } {
    const result = schema.safeParse(input instanceof FormData ? Object.fromEntries(input) : input);
    if (result.success) return { ok: true, data: result.data };
    const errors: FieldErrors = {};
    for (const issue of result.error.issues) errors[issue.path.join(".") || "form"] ??= issue.message;
    return { ok: false, errors };
}
