import { Form, Link } from "react-router";
import { ArrowRight, ChevronDown, Search } from "lucide-react";
import { TripCard } from "~/components/trip-card";
import { Button, ButtonLink, Stars } from "~/components/ui";
import { cn, formatDay, money, plural } from "~/lib/format";
import { upcomingMonths } from "~/lib/months";
import { FAQS } from "~/lib/site";
import { getUser } from "~/server/auth.server";
import { departureBoard, listStates, listTrips, recentReviews, savedTripIds } from "~/server/trips.server";
import type { Route } from "./+types/home";

export async function loader({ context }: Route.LoaderArgs) {
    const user = getUser(context);
    const [board, states, featured, reviews, saved] = await Promise.all([
        departureBoard(7), listStates(), listTrips({}, { featured: true, limit: 6 }), recentReviews(3), user ? savedTripIds(user.id) : ([] as string[]),
    ]);
    return { board, states, featured: featured.trips, reviews, saved, months: upcomingMonths() };
}

const SectionTitle = ({ title, to, link }: { title: string; to?: string; link?: string }) => (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
        {to && <Link to={to} className="flex items-center gap-1.5 font-semibold text-brand hover:underline">{link} <ArrowRight size={17} aria-hidden /></Link>}
    </div>
);

const Hero = ({ states, months, trips }: { states: string[]; months: { value: string; label: string }[]; trips: number }) => (
    <section className="relative">
        <div className="relative isolate overflow-hidden bg-night">
            <img src="/assets/images/4.jpg" alt="" className="absolute inset-0 -z-10 size-full object-cover object-[70%_55%]" />
            <span className="absolute inset-0 -z-10 bg-linear-to-t from-night from-15% via-night/80 to-night/5 md:bg-linear-to-r md:from-0% md:from-night/95 md:via-night/60 md:to-transparent" />
            <div className="wrapper flex min-h-[30rem] flex-col justify-end gap-4 pt-40 pb-28 text-night-ink md:min-h-[34rem] md:justify-center md:pt-16">
                <h1 className="max-w-2xl text-5xl leading-[1.02] font-semibold tracking-tight sm:text-6xl lg:text-7xl">See India in good company</h1>
                <p className="max-w-lg text-lg leading-8 text-night-ink/90">
                    {plural(trips, "small-group trip")} with fixed dates and a plan for every day. Hold your seat for free and pay once we confirm.
                </p>
            </div>
        </div>
        <div className="wrapper relative z-10 -mt-16">
            <Form action="/trips" className="card grid gap-3 p-4 shadow-lift sm:grid-cols-2 sm:p-5 md:grid-cols-[1.3fr_1fr_1fr_auto] md:items-end">
                <label className="flex flex-col gap-1.5 text-sm font-semibold">Place or interest<input name="q" type="search" placeholder="Temples, beaches, Leh" className="input font-normal" /></label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">State
                    <select name="state" className="input font-normal"><option value="">Anywhere in India</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">Leaving in
                    <select name="month" className="input font-normal"><option value="">Any month</option>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
                </label>
                <Button type="submit" size="lg" className="sm:max-md:self-end"><Search size={18} aria-hidden /> Find trips</Button>
            </Form>
        </div>
    </section>
);

type BoardRow = Awaited<ReturnType<typeof departureBoard>>[number];

const Board = ({ rows }: { rows: BoardRow[] }) => (
    <section id="dates" className="wrapper pt-20">
        <div className="on-night overflow-hidden rounded-2xl bg-night text-night-ink">
            <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-6 pb-5 sm:px-8 sm:pt-8">
                <h2 className="text-3xl font-semibold sm:text-4xl">Next departures</h2>
                <Link to="/trips?sort=soonest" className="font-semibold text-marigold hover:underline">See every trip</Link>
            </div>
            <ul>
                {rows.map((d) => (
                    <li key={d.id} className="border-t border-night-line">
                        <Link to={`/trips/${d.slug}?date=${d.id}`} className="board-type grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-4 px-5 py-3.5 hover:bg-night-2 sm:grid-cols-[6rem_1fr_5rem_8rem_7rem_1.5rem] sm:px-8">
                            <span className="text-xl font-semibold text-marigold sm:text-2xl">{formatDay(d.startDate, "short")}</span>
                            <span className="min-w-0">
                                <span className="block truncate text-lg font-medium sm:text-xl">{d.title}</span>
                                <span className="block truncate text-base text-night-ink-2">{d.city}, {d.state}<span className="sm:hidden"> · {plural(d.seatsLeft, "seat")} left</span></span>
                            </span>
                            <span className="hidden text-night-ink-2 sm:block">{plural(d.durationDays, "day")}</span>
                            <span className={cn("hidden sm:block", d.seatsLeft <= 4 ? "font-semibold text-marigold" : "text-night-ink-2")}>{plural(d.seatsLeft, "seat")} left</span>
                            <span className="text-right text-lg font-medium">{money(d.price)}</span>
                            <ArrowRight size={18} className="hidden text-night-ink-2 sm:block" aria-hidden />
                        </Link>
                    </li>
                ))}
                {!rows.length && <li className="border-t border-night-line px-8 py-10 text-night-ink-2">New dates are being planned. Please check back soon.</li>}
            </ul>
        </div>
    </section>
);

export default function Home({ loaderData: { board, states, featured, reviews, saved, months } }: Route.ComponentProps) {
    const total = states.reduce((n, s) => n + s.trips, 0);
    return (
        <div className="pb-24">
            <Hero states={states.map((s) => s.state).sort()} months={months} trips={total} />
            <Board rows={board} />

            <section className="wrapper flex flex-col gap-7 pt-20">
                <SectionTitle title="Trips people love" to="/trips" link="All trips" />
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{featured.map((t) => <TripCard key={t.id} trip={t} saved={saved.includes(t.id)} />)}</div>
            </section>

            <section className="wrapper flex flex-col gap-7 pt-20">
                <SectionTitle title="Pick a corner of India" />
                <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                    {states.slice(0, 8).map((s, i) => (
                        <li key={s.state} className={cn((i === 0 || i === 5) && "md:col-span-2", i > 5 && "md:hidden")}>
                            <Link to={`/trips?state=${encodeURIComponent(s.state)}`} className="group relative block h-44 overflow-hidden rounded-2xl sm:h-56">
                                <img src={s.imageUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                                <span className="absolute inset-0 bg-linear-to-t from-night/90 via-night/15 to-transparent" />
                                <span className="absolute inset-x-4 bottom-3.5 text-night-ink">
                                    <strong className="block font-display text-xl leading-tight font-semibold sm:text-2xl">{s.state}</strong>
                                    <span className="text-sm">{plural(s.trips, "trip")}</span>
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>

            {reviews.length > 0 && (
                <section className="wrapper flex flex-col gap-7 pt-20">
                    <SectionTitle title="From people who went" />
                    <ul className="grid gap-6 md:grid-cols-3">
                        {reviews.map((r) => (
                            <li key={r.id} className="card flex flex-col gap-3 p-6">
                                <Stars value={r.rating} />
                                <blockquote className="flex-1 text-lg leading-8">{r.comment}</blockquote>
                                <p className="text-sm text-ink-2"><strong className="text-ink">{r.author}</strong> on <Link to={`/trips/${r.slug}`} className="text-brand hover:underline">{r.trip}</Link></p>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section id="help" className="wrapper grid gap-8 pt-20 lg:grid-cols-[1fr_1.6fr]">
                <div className="flex flex-col items-start gap-4">
                    <h2 className="text-3xl font-semibold sm:text-4xl">Good to know before you book</h2>
                    <p className="max-w-sm text-ink-2">Not sure where to go? Answer a few questions and we'll narrow it down to three trips.</p>
                    <ButtonLink to="/suggest" variant="outline">Help me choose</ButtonLink>
                </div>
                <ul className="card divide-y divide-line">
                    {FAQS.map((f) => (
                        <li key={f.q}>
                            <details className="group px-5 sm:px-6">
                                <summary className="flex list-none items-center justify-between gap-4 py-4.5 text-lg font-medium">{f.q}<ChevronDown size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden /></summary>
                                <p className="max-w-2xl pb-5 leading-7 text-ink-2">{f.a}</p>
                            </details>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
