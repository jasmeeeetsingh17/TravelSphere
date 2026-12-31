import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
    // Traveller site
    layout("routes/site/layout.tsx", [
        index("routes/site/home.tsx"),
        route("trips", "routes/site/trips.tsx"),
        route("trips/:slug", "routes/site/trip.tsx"),
        route("suggest", "routes/site/suggest.tsx"),
        route("book/:departureId", "routes/site/book.tsx"),
        route("login", "routes/auth/login.tsx"),
        route("register", "routes/auth/register.tsx"),
        layout("routes/account/layout.tsx", prefix("account", [
            index("routes/account/bookings.tsx"),
            route("saved", "routes/account/saved.tsx"),
            route("profile", "routes/account/profile.tsx"),
        ])),
        route("account/bookings/:reference", "routes/account/booking.tsx"),
    ]),
    route("saved", "routes/site/save-trip.ts"),
    route("logout", "routes/auth/logout.ts"),

    // Staff panel. The layout's middleware checks for an admin before any of these run.
    route("admin/login", "routes/auth/admin-login.tsx"),
    layout("routes/admin/layout.tsx", prefix("admin", [
        index("routes/admin/dashboard.tsx"),
        route("analytics", "routes/admin/analytics.tsx"),
        route("bookings", "routes/admin/bookings.tsx"),
        route("bookings/new", "routes/admin/booking-new.tsx"),
        route("bookings/export", "routes/admin/bookings-export.ts"),
        route("bookings/:id", "routes/admin/booking.tsx"),
        route("departures", "routes/admin/departures.tsx"),
        route("departures/:id", "routes/admin/departure.tsx"),
        route("trips", "routes/admin/trips.tsx"),
        route("trips/new", "routes/admin/trip-new.tsx"),
        route("trips/:id", "routes/admin/trip-edit.tsx"),
        route("people", "routes/admin/people.tsx"),
        route("reviews", "routes/admin/reviews.tsx"),
    ])),

    // Addresses from the earlier version of the site
    route("travel/:slug?", "routes/site/old-links.ts"),
] satisfies RouteConfig;
