import { useState } from "react";
import { Link, data } from "react-router";
import { Check, ChevronLeft, CloudSun, Share2, X } from "lucide-react";
import { Itinerary } from "~/components/itinerary";
import { SaveButton, TripCard } from "~/components/trip-card";
import { Button, ButtonLink, Notice, Rating, Stars, Tag } from "~/components/ui";
import { addDays, cn, formatDay, formatWhen, money, plural } from "~/lib/format";
import { MAX_TRAVELLERS } from "~/lib/validation";
import { getUser } from "~/server/auth.server";
import { getTripPage, savedTripIds } from "~/server/trips.server";
import type { Route } from "./+types/trip";

export const meta = ({ loaderData }: Route.MetaArgs) =>
    loaderData
        ? [
              { title: `${loaderData.trip.title} | TravelSphere` },
              { name: "description", content: loaderData.trip.description.slice(0, 160) },
              { property: "og:image", content: loaderData.trip.imageUrl },
          ]
        : [{ title: "Trip not found | TravelSphere" }];

export async function loader({ params, request, context }: Route.LoaderArgs) {
    const user = getUser(context);
    const page = await getTripPage(params.slug, user);
    if (!page) throw data(null, { status: 404 });
    const wanted = new URL(request.url).searchParams.get("date");
    return { ...page, wanted, savedIds: user ? await savedTripIds(user.id) : [] };
}

type Loaded = Route.ComponentProps["loaderData"];

const BookingCard = ({ departures, wanted, durationDays, price }: { departures: Loaded["departures"]; wanted: string | null; durationDays: number; price: number }) => {
    const open = departures.filter((d) => d.seatsLeft > 0);
    const [chosen, setChosen] = useState(open.find((d) => d.id === wanted)?.id ?? open[0]?.id);
    const [people, setPeople] = useState(2);
    const date = open.find((d) => d.id === chosen);
    const max = Math.min(MAX_TRAVELLERS, date?.seatsLeft ?? 1);
    const travellers = Math.min(people, max);

    if (!date)
        return (
            <aside className="card p-6">
                <h2 className="text-2xl font-semibold">No dates open</h2>
                <p className="mt-2 text-ink-2">Every date is sold out or not announced yet. Save the trip and check back, or call us.</p>
            </aside>
        );
    return (
        <aside id="book" className="card flex flex-col gap-5 p-5 shadow-lift sm:p-6 lg:sticky lg:top-22">
            <p className="leading-tight"><span className="font-display text-3xl font-semibold">{money(date.price)}</span> <span className="text-ink-2">per person</span>{date.price < price && <span className="mt-1 block text-sm text-bloom"><s className="text-ink-3">{money(price)}</s> Lower price on this date</span>}</p>

            <fieldset>
                <legend className="mb-2 text-sm font-semibold">Departure date</legend>
                <div className="flex max-h-72 flex-col gap-2 overflow-y-auto p-0.5">
                    {departures.map((d) => {
                        const soldOut = d.seatsLeft < 1;
                        return (
                            <label key={d.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-brand", soldOut && "cursor-not-allowed opacity-55")}>
                                <input type="radio" name="departure" className="size-4 accent-brand" checked={d.id === date.id} disabled={soldOut} onChange={() => setChosen(d.id)} />
                                <span className="flex-1 leading-snug">
                                    <strong className="block font-semibold">{formatDay(d.startDate, "short")} to {formatDay(addDays(d.startDate, durationDays - 1))}</strong>
                                    <span className={cn("text-sm", d.seatsLeft <= 4 ? "font-medium text-bloom" : "text-ink-2")}>{soldOut ? "Sold out" : `${plural(d.seatsLeft, "seat")} left`}</span>
                                </span>
                                <span className="text-sm tabular-nums">{money(d.price)}</span>
                            </label>
                        );
                    })}
                </div>
            </fieldset>

            <div className="flex items-center justify-between">
                <span className="text-sm font-semibold" id="people-label">Travellers</span>
                <span className="flex items-center gap-3" role="group" aria-labelledby="people-label">
                    <Button variant="outline" size="sm" className="w-9 px-0" aria-label="One fewer" disabled={travellers <= 1} onClick={() => setPeople(travellers - 1)}>−</Button>
                    <strong className="w-6 text-center tabular-nums" aria-live="polite">{travellers}</strong>
                    <Button variant="outline" size="sm" className="w-9 px-0" aria-label="One more" disabled={travellers >= max} onClick={() => setPeople(travellers + 1)}>+</Button>
                </span>
            </div>
            <p className="flex justify-between border-t border-line pt-4"><span className="text-ink-2">Total</span><strong className="text-lg tabular-nums">{money(date.price * travellers)}</strong></p>
            <ButtonLink to={`/book/${date.id}?travellers=${travellers}`} size="lg">Request this date</ButtonLink>
            <p className="-mt-2 text-center text-sm text-ink-2">No payment now. We call you to confirm.</p>
        </aside>
    );
};

const ShareButton = ({ title }: { title: string }) => {
    const [copied, setCopied] = useState(false);
    const share = async () => {
        try {
            if (navigator.share) return await navigator.share({ title, url: location.href });
            await navigator.clipboard.writeText(location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // the share sheet was closed
        }
    };
    return <Button variant="outline" size="sm" className="h-10" onClick={share}><Share2 size={16} aria-hidden /> {copied ? "Link copied" : "Share"}</Button>;
};

const Heading = ({ children }: { children: React.ReactNode }) => <h2 className="mb-4 text-2xl font-semibold sm:text-3xl">{children}</h2>;

export default function TripPage({ loaderData }: Route.ComponentProps) {
    const { trip, days, departures, reviews, saved, similar, savedIds, wanted } = loaderData;
    const rating = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : null;
    const facts = [["Length", plural(trip.durationDays, "day")], ["Style", trip.style], ["Best for", trip.groupType], ["Comfort", trip.budget], ["Best time", trip.bestTime || "All year"]];

    return (
        <div className="wrapper pt-6 pb-24">
            {trip.status !== "published" && <div className="mb-5"><Notice tone="warn">Only staff can see this page. The trip is {trip.status === "draft" ? "a draft" : "archived"}.</Notice></div>}
            <div className="flex items-center justify-between gap-3">
                <Link to="/trips" className="flex items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> All trips</Link>
                <span className="flex gap-2"><ShareButton title={trip.title} /><SaveButton tripId={trip.id} saved={saved} className="border border-line shadow-none" /></span>
            </div>

            <header className="mt-5 flex flex-col gap-3">
                <h1 className="max-w-4xl text-4xl leading-[1.05] font-semibold sm:text-5xl lg:text-6xl">{trip.title}</h1>
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">{trip.city}, {trip.state} <Rating value={rating} count={reviews.length} /></p>
            </header>
            <img src={trip.imageUrl} alt={`Illustration of ${trip.city}, ${trip.state}`} className="mt-6 h-64 w-full rounded-2xl object-cover sm:h-96 lg:h-[28rem]" />

            <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_23rem] lg:items-start">
                <div className="flex min-w-0 flex-col gap-12">
                    <section>
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-line pb-6 sm:grid-cols-5">
                            {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-ink-3">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
                        </dl>
                        <p className="mt-6 max-w-[65ch] text-lg leading-8">{trip.description}</p>
                        {trip.interests.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">{trip.interests.map((i) => <li key={i}><Tag tone="brand">{i}</Tag></li>)}</ul>}
                    </section>

                    <section><Heading>What you'll do each day</Heading><Itinerary days={days} /></section>

                    {(trip.inclusions.length > 0 || trip.exclusions.length > 0) && (
                        <section>
                            <Heading>What the price covers</Heading>
                            <div className="grid gap-8 sm:grid-cols-2">
                                {[{ title: "Included", items: trip.inclusions, Icon: Check, tone: "text-good" }, { title: "Not included", items: trip.exclusions, Icon: X, tone: "text-ink-3" }].map(({ title, items, Icon, tone }) => (
                                    <div key={title}>
                                        <h3 className="mb-3 text-lg font-semibold">{title}</h3>
                                        <ul className="flex flex-col gap-2.5">{items.map((x) => <li key={x} className="flex gap-2.5 leading-6"><Icon size={18} className={cn("mt-0.5 shrink-0", tone)} aria-hidden /> {x}</li>)}</ul>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {trip.weather.length > 0 && (
                        <section>
                            <Heading>Weather</Heading>
                            <ul className="flex flex-col gap-2.5">{trip.weather.map((w) => <li key={w} className="flex gap-3"><CloudSun size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden /> {w}</li>)}</ul>
                        </section>
                    )}

                    <section>
                        <Heading>Reviews</Heading>
                        {reviews.length ? (
                            <ul className="flex flex-col divide-y divide-line border-y border-line">
                                {reviews.map((r) => (
                                    <li key={r.id} className="flex flex-col gap-2 py-5">
                                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars value={r.rating} /> <strong>{r.author}</strong> <span className="text-sm text-ink-3">{formatWhen(r.createdAt)}</span></p>
                                        <p className="max-w-[65ch] leading-7 text-ink-2">{r.comment}</p>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-ink-2">No reviews yet. Only people who have been on the trip can leave one.</p>
                        )}
                    </section>
                </div>
                <div className="max-lg:row-start-1 lg:h-full"><BookingCard departures={departures} wanted={wanted} durationDays={trip.durationDays} price={trip.pricePerPerson} /></div>
            </div>

            {similar.length > 0 && (
                <section className="pt-16"><Heading>You might also like</Heading><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{similar.map((t) => <TripCard key={t.id} trip={t} saved={savedIds.includes(t.id)} />)}</div></section>
            )}
        </div>
    );
}
