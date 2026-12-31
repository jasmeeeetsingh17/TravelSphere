import { useState } from "react";
import { Form, Link, useNavigation, useSearchParams, useSubmit } from "react-router";
import { SearchX, SlidersHorizontal, X } from "lucide-react";
import { TripCard } from "~/components/trip-card";
import { Button, ButtonLink, Empty, Pager } from "~/components/ui";
import { travelStyles, travellerGroups, TRIP_LENGTHS, type TripLength } from "~/constants";
import { cn, money, plural } from "~/lib/format";
import { upcomingMonths } from "~/lib/months";
import { getUser } from "~/server/auth.server";
import { listStates, listTrips, PAGE_SIZE, savedTripIds, SORTS, type Sort } from "~/server/trips.server";
import type { Route } from "./+types/trips";

export const meta = () => [{ title: "All trips | TravelSphere" }, { name: "description", content: "Browse small-group trips across India by place, month, price and length." }];

const PRICES = [10_000, 20_000, 35_000, 50_000];

export async function loader({ request, context }: Route.LoaderArgs) {
    const p = new URL(request.url).searchParams;
    const text = (k: string) => p.get(k)?.trim().slice(0, 80) || undefined;
    const known = <T extends string>(k: string, options: readonly T[]) => options.find((o) => o === p.get(k));
    const filters = {
        q: text("q"), state: text("state"), style: text("style"), group: text("group"),
        month: /^\d{4}-\d{2}$/.test(p.get("month") ?? "") ? p.get("month")! : undefined,
        maxPrice: PRICES.find((n) => String(n) === p.get("maxPrice")),
        length: known("length", Object.keys(TRIP_LENGTHS)) as TripLength | undefined,
        sort: known("sort", Object.keys(SORTS)) as Sort | undefined,
        page: Math.min(500, Math.max(1, Math.floor(Number(p.get("page"))) || 1)),
    };
    const user = getUser(context);
    const [result, states, saved] = await Promise.all([listTrips(filters), listStates(), user ? savedTripIds(user.id) : ([] as string[])]);
    return { ...result, page: filters.page, pages: Math.ceil(result.total / PAGE_SIZE), states: states.map((s) => s.state).sort(), months: upcomingMonths(), sorts: SORTS, saved };
}

export default function Trips({ loaderData }: Route.ComponentProps) {
    const { trips, total, page, pages, states, months, sorts, saved } = loaderData;
    const [params] = useSearchParams();
    const submit = useSubmit();
    const busy = useNavigation().location?.pathname === "/trips";
    const [showFilters, setShowFilters] = useState(false); // phones only; always shown on wide screens
    const value = (k: string) => params.get(k) ?? "";

    const groups: { name: string; label: string; any: string; options: { value: string; label: string }[] }[] = [
        { name: "state", label: "State", any: "Anywhere in India", options: states.map((s) => ({ value: s, label: s })) },
        { name: "month", label: "Leaving in", any: "Any month", options: months },
        { name: "maxPrice", label: "Price per person", any: "Any price", options: PRICES.map((n) => ({ value: String(n), label: `Up to ${money(n)}` })) },
        { name: "length", label: "Length", any: "Any length", options: Object.entries(TRIP_LENGTHS).map(([value, label]) => ({ value, label })) },
        { name: "style", label: "Style", any: "Any style", options: travelStyles.map((s) => ({ value: s, label: s })) },
        { name: "group", label: "Best for", any: "Anyone", options: travellerGroups.map((s) => ({ value: s, label: s })) },
    ];
    const active = [
        ...(value("q") ? [{ name: "q", label: `“${value("q")}”` }] : []),
        ...groups.flatMap((g) => (value(g.name) ? [{ name: g.name, label: g.options.find((o) => o.value === value(g.name))?.label ?? value(g.name) }] : [])),
    ];
    const without = (name: string) => {
        const next = new URLSearchParams(params);
        next.delete(name);
        next.delete("page");
        return `?${next}`;
    };

    return (
        <div className="wrapper flex flex-col gap-6 py-10">
            <h1 className="text-4xl font-semibold sm:text-5xl">All trips</h1>

            <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:items-start">
                {/* Choosing an option applies it at once. The button is for the search box, and for anyone without JavaScript. */}
                <Form id="filters" key={params.toString()} onChange={(e) => (e.target as HTMLElement).tagName === "SELECT" && submit(e.currentTarget, { preventScrollReset: true })} className="card lg:sticky lg:top-22">
                    <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters} className="flex w-full items-center gap-2 px-5 py-4 font-semibold lg:hidden">
                        <SlidersHorizontal size={18} aria-hidden /> Filters {active.length > 0 && <span className="text-brand">({active.length})</span>}
                    </button>
                    <div className={cn("flex-col gap-4 px-5 pt-1 pb-5 lg:flex lg:pt-5", showFilters ? "flex" : "hidden")}>
                        <label className="flex flex-col gap-1.5 text-sm font-semibold">Search<input name="q" type="search" defaultValue={value("q")} placeholder="Place or interest" className="input font-normal" /></label>
                        {groups.map((g) => (
                            <label key={g.name} className="flex flex-col gap-1.5 text-sm font-semibold">{g.label}
                                <select name={g.name} defaultValue={value(g.name)} className="input font-normal"><option value="">{g.any}</option>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                            </label>
                        ))}
                        <Button type="submit" variant="outline">Search</Button>
                    </div>
                </Form>

                <div className="flex min-w-0 flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-ink-2" role="status"><strong className="text-ink">{plural(total, "trip")}</strong> found</p>
                        <label className="flex items-center gap-2 text-sm text-ink-2">Sort by
                            <select key={value("sort")} name="sort" form="filters" defaultValue={value("sort")} onChange={(e) => submit(e.currentTarget.form, { preventScrollReset: true })} className="input w-auto"><option value="">Recommended</option>{Object.entries(sorts).slice(1).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        </label>
                    </div>
                    {active.length > 0 && (
                        <ul className="flex flex-wrap items-center gap-2">
                            {active.map((f) => (
                                <li key={f.name}><Link to={without(f.name)} aria-label={`Remove filter: ${f.label}`} className="flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand hover:bg-line">{f.label} <X size={14} aria-hidden /></Link></li>
                            ))}
                            <li><Link to="/trips" className="px-2 text-sm font-semibold text-ink-2 hover:underline">Clear all</Link></li>
                        </ul>
                    )}
                    {trips.length ? (
                        <div className={cn("grid gap-6 transition-opacity sm:grid-cols-2 xl:grid-cols-3", busy && "opacity-60")}>{trips.map((t) => <TripCard key={t.id} trip={t} saved={saved.includes(t.id)} />)}</div>
                    ) : (
                        <Empty Icon={SearchX} title="No trips match these filters" action={<ButtonLink to="/trips" variant="outline">Clear all filters</ButtonLink>}>Try removing one, or pick a different month.</Empty>
                    )}
                    <Pager page={page} pages={pages} params={params} />
                </div>
            </div>
        </div>
    );
}
