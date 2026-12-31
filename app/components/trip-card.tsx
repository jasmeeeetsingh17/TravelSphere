import { Link, useFetcher, useLocation } from "react-router";
import { Heart } from "lucide-react";
import type { TripCardData } from "~/server/trips.server";
import { cn, formatDay, money, plural } from "~/lib/format";
import { useUser } from "~/lib/use-user";
import { Rating } from "./ui";

/** Heart button. Guests are sent to sign in and then brought back. */
export const SaveButton = ({ tripId, saved, className }: { tripId: string; saved: boolean; className?: string }) => {
    const user = useUser();
    const { pathname, search } = useLocation();
    const fetcher = useFetcher();
    const on = fetcher.formData ? fetcher.formData.get("saved") === "true" : saved; // show the change straight away
    const look = cn("grid size-10 place-items-center rounded-full bg-surface text-ink shadow-sm hover:text-bloom", className);

    if (!user) return <Link to={`/login?next=${encodeURIComponent(pathname + search)}`} aria-label="Sign in to save this trip" className={look}><Heart size={19} /></Link>;
    return (
        <fetcher.Form method="post" action="/saved">
            <input type="hidden" name="tripId" value={tripId} />
            <button name="saved" value={String(!on)} aria-pressed={on} aria-label={on ? "Remove from saved trips" : "Save this trip"} className={cn(look, on && "text-bloom")}>
                <Heart size={19} className={cn(on && "fill-current")} />
            </button>
        </fetcher.Form>
    );
};

export const TripCard = ({ trip, saved }: { trip: TripCardData; saved: boolean }) => (
    <article className="card group relative flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
        <div className="relative aspect-[16/10] overflow-hidden bg-sunken">
            <img src={trip.imageUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
            <SaveButton tripId={trip.id} saved={saved} className="absolute top-3 right-3 z-10" />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm text-ink-2">{trip.city}, {trip.state}</p>
                {trip.rating !== null && <Rating value={trip.rating} count={trip.reviewCount} className="shrink-0" />}
            </div>
            <h3 className="text-xl leading-snug font-semibold">
                <Link to={`/trips/${trip.slug}`} className="after:absolute after:inset-0 group-hover:text-brand">{trip.title}</Link>
            </h3>
            <p className="text-sm text-ink-2">{plural(trip.durationDays, "day")} · {trip.style}</p>
            <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                <p className="leading-tight">
                    <span className="font-display text-xl font-semibold">{money(trip.fromPrice)}</span>
                    <span className="block text-sm text-ink-3">per person</span>
                </p>
                <p className="text-right text-sm leading-tight text-ink-2">
                    {trip.nextDeparture ? <><span className="block text-ink-3">Next date</span>{formatDay(trip.nextDeparture, "short")}</> : "No dates open"}
                </p>
            </div>
        </div>
    </article>
);
