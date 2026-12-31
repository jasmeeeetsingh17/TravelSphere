import { useState } from "react";
import { Link, data, redirect, useBlocker, useFetcher, useSearchParams } from "react-router";
import { ArrowDown, ArrowUp, ChevronLeft, ExternalLink, Plus, Trash2 } from "lucide-react";
import { ActionButton, PageHead, Panel } from "~/components/admin";
import { Button, ButtonLink, Field, Notice, Select, TextArea } from "~/components/ui";
import { budgetOptions, groupTypes, indianStates, interests, STATE_IMAGES, TRIP_IMAGES, travelStyles } from "~/constants";
import { cn } from "~/lib/format";
import { parse, tripSchema, type FieldErrors, type TripInput } from "~/lib/validation";
import { requireAdmin } from "~/server/auth.server";
import { attempt, uuidOr404 } from "~/server/errors.server";
import { deleteTrip, getTripForEdit, saveTrip, setTripStatus } from "~/server/trips.server";
import { TripTag } from "./trips";
import type { Route } from "./+types/trip-edit";

export async function loader({ params }: Route.LoaderArgs) {
    const trip = await getTripForEdit(uuidOr404(params.id));
    if (!trip) throw data(null, { status: 404 });
    return { trip };
}

type Reply = { done?: string; error?: string; errors?: FieldErrors };

export async function action({ params, request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const id = uuidOr404(params.id);
    if (request.headers.get("Content-Type")?.includes("json")) {
        const input = parse(tripSchema, await request.json());
        if (!input.ok) return data<Reply>({ errors: input.errors, error: "Some details need fixing before this can be saved." }, { status: 400 });
        const result = await attempt(() => saveTrip(input.data, { id, adminId: admin.id }));
        return data<Reply>(result.ok ? { done: "Saved." } : { error: result.error });
    }
    const intent = (await request.formData()).get("intent");
    if (intent === "delete") {
        const result = await attempt(() => deleteTrip(id));
        return result.ok ? redirect("/admin/trips") : data<Reply>({ error: result.error }, { status: 409 });
    }
    if (intent === "published") {
        // A trip can only go live when everything travellers need is filled in
        const check = parse(tripSchema, await getTripForEdit(id));
        if (!check.ok) return data<Reply>({ error: `Finish the trip and save it first. ${Object.values(check.errors)[0]}` }, { status: 400 });
    }
    if (intent !== "published" && intent !== "archived" && intent !== "draft") return data<Reply>({ error: "Unknown action." }, { status: 400 });
    const result = await attempt(() => setTripStatus(id, intent));
    return data<Reply>({ error: result.error });
}

const PICTURES = [...new Set([...TRIP_IMAGES, ...Object.values(STATE_IMAGES)])];
const options = (list: readonly string[]) => list.map((o) => <option key={o}>{o}</option>);
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

export default function EditTrip({ loaderData: { trip } }: Route.ComponentProps) {
    const [params] = useSearchParams();
    const fetcher = useFetcher<Reply>();
    const errors = fetcher.data?.errors ?? {};
    const [dirty, setDirty] = useState(false);
    const [form, setForm] = useState(() => {
        const { title, description, city, state, style, groupType, budget, imageUrl, bestTime, featured } = trip;
        return {
            title, description, city, state, style, groupType, budget, imageUrl, bestTime, featured, pricePerPerson: String(trip.pricePerPerson), interests: trip.interests,
            inclusions: trip.inclusions.join("\n"), exclusions: trip.exclusions.join("\n"), weather: trip.weather.join("\n"),
            days: trip.days.map((d) => ({ key: d.id, location: d.location, activities: d.activities.map((a) => ({ ...a, key: crypto.randomUUID() })) })),
        };
    });
    useBlocker(() => dirty && !confirm("Leave without saving your changes?"));

    const change = (patch: Partial<typeof form>) => { setDirty(true); setForm((f) => ({ ...f, ...patch })); };
    const text = (key: "title" | "description" | "city" | "bestTime" | "inclusions" | "exclusions" | "weather" | "pricePerPerson" | "state" | "style" | "groupType" | "budget" | "imageUrl") => ({
        value: form[key], onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }), error: errors[key],
    });
    type FormDay = (typeof form)["days"][number];
    const setDay = (i: number, patch: Partial<FormDay>) => change({ days: form.days.map((d, n) => (n === i ? { ...d, ...patch } : d)) });
    const setActivity = (i: number, a: number, patch: Partial<FormDay["activities"][number]>) => setDay(i, { activities: form.days[i].activities.map((x, n) => (n === a ? { ...x, ...patch } : x)) });
    const moveDay = (i: number, by: number) => { const days = [...form.days]; [days[i], days[i + by]] = [days[i + by], days[i]]; change({ days }); };

    const save = () => {
        const payload: TripInput = {
            ...form, pricePerPerson: Number(form.pricePerPerson), inclusions: lines(form.inclusions), exclusions: lines(form.exclusions), weather: lines(form.weather),
            days: form.days.map((d) => ({ location: d.location, activities: d.activities.map(({ time, description }) => ({ time, description })) })),
        };
        setDirty(false);
        fetcher.submit(payload, { method: "post", encType: "application/json" });
    };
    const busy = fetcher.state !== "idle";

    return (
        <>
            <Link to="/admin/trips" className="flex w-fit items-center gap-1 font-medium text-ink-2 hover:text-brand"><ChevronLeft size={18} aria-hidden /> Trips</Link>
            <PageHead title={<span className="flex flex-wrap items-center gap-3">{trip.title} <TripTag status={trip.status} /></span>}>
                <ButtonLink to={`/trips/${trip.slug}`} target="_blank" variant="outline" size="sm"><ExternalLink size={16} aria-hidden /> Preview</ButtonLink>
                <ButtonLink to={`/admin/departures?trip=${trip.id}`} variant="outline" size="sm">Dates</ButtonLink>
                {trip.status === "published" ? <ActionButton fields={{ intent: "archived" }} variant="outline" ask="Hide this trip from the website? Existing bookings stay as they are.">Archive</ActionButton> : <ActionButton fields={{ intent: "published" }}>Publish</ActionButton>}
            </PageHead>
            {params.has("drafted") && trip.status === "draft" && <Notice tone="warn">AI wrote this draft. Check the places, times, price and picture before you publish it.</Notice>}

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr] xl:items-start">
                <div className="flex min-w-0 flex-col gap-6">
                    <Panel title="Basics">
                        <div className="flex flex-col gap-4">
                            <Field label="Title" {...text("title")} maxLength={120} />
                            <TextArea label="Description" rows={4} {...text("description")} maxLength={2000} />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="City" {...text("city")} /><Select label="State" {...text("state")}>{options(indianStates)}</Select>
                                <Select label="Style" {...text("style")}>{options(travelStyles)}</Select><Select label="Best for" {...text("groupType")}>{options(groupTypes)}</Select>
                                <Select label="Budget" {...text("budget")}>{options(budgetOptions)}</Select><Field label="Price per person (₹)" type="number" min={1} {...text("pricePerPerson")} />
                            </div>
                        </div>
                    </Panel>
                    <Panel title="Itinerary" note="The trip's length is the number of days here">
                        {errors.days && <Notice>{errors.days}</Notice>}
                        <ol className="flex flex-col gap-4">
                            {form.days.map((d, i) => (
                                <li key={d.key} className="rounded-xl border border-line p-4">
                                    <div className="flex flex-wrap items-end gap-2">
                                        <Field label={`Day ${i + 1}`} value={d.location} placeholder="Place" onChange={(e) => setDay(i, { location: e.target.value })} error={errors[`days.${i}.location`]} className="min-w-40 flex-1" />
                                        <span className="flex">
                                            <Button variant="quiet" className="px-3" aria-label={`Move day ${i + 1} up`} disabled={i === 0} onClick={() => moveDay(i, -1)}><ArrowUp size={17} /></Button>
                                            <Button variant="quiet" className="px-3" aria-label={`Move day ${i + 1} down`} disabled={i === form.days.length - 1} onClick={() => moveDay(i, 1)}><ArrowDown size={17} /></Button>
                                            <Button variant="quiet" className="px-3 hover:text-bad" aria-label={`Remove day ${i + 1}`} disabled={form.days.length === 1} onClick={() => change({ days: form.days.filter((_, n) => n !== i) })}><Trash2 size={17} /></Button>
                                        </span>
                                    </div>
                                    <ul className="mt-3 flex flex-col gap-2">
                                        {d.activities.map((a, n) => (
                                            <li key={a.key} className="grid grid-cols-[6.5rem_1fr_auto] gap-2">
                                                <input aria-label="Time" value={a.time} placeholder="09:00 AM" maxLength={20} onChange={(e) => setActivity(i, n, { time: e.target.value })} className="input" />
                                                <input aria-label="Activity" value={a.description} placeholder="What happens" maxLength={300} onChange={(e) => setActivity(i, n, { description: e.target.value })} className="input" />
                                                <Button variant="quiet" className="px-3 hover:text-bad" aria-label="Remove activity" onClick={() => setDay(i, { activities: d.activities.filter((_, x) => x !== n) })}><Trash2 size={16} /></Button>
                                            </li>
                                        ))}
                                    </ul>
                                    {d.activities.length < 12 && <Button variant="quiet" size="sm" className="mt-2" onClick={() => setDay(i, { activities: [...d.activities, { time: "", description: "", key: crypto.randomUUID() }] })}><Plus size={16} aria-hidden /> Activity</Button>}
                                </li>
                            ))}
                        </ol>
                        {form.days.length < 30 && <Button variant="outline" size="sm" className="mt-4" onClick={() => change({ days: [...form.days, { key: crypto.randomUUID(), location: "", activities: [] }] })}><Plus size={16} aria-hidden /> Add a day</Button>}
                    </Panel>
                </div>
                <div className="flex min-w-0 flex-col gap-6">
                    <Panel title="Picture">
                        <img src={form.imageUrl} alt="" className="mb-3 h-44 w-full rounded-xl bg-sunken object-cover" />
                        <div className="mb-3 grid grid-cols-6 gap-1.5">{PICTURES.map((p, i) => <button key={p} type="button" aria-label={`Picture ${i + 1}`} aria-pressed={p === form.imageUrl} onClick={() => change({ imageUrl: p })} className={cn("overflow-hidden rounded-md ring-brand", p === form.imageUrl && "ring-2 ring-offset-2 ring-offset-surface")}><img src={p} alt="" loading="lazy" className="h-9 w-full object-cover" /></button>)}</div>
                        <Field label="Or paste a link" {...text("imageUrl")} />
                    </Panel>
                    <Panel title="Details">
                        <div className="flex flex-col gap-4">
                            <TextArea label="Included" hint="One per line" {...text("inclusions")} /><TextArea label="Not included" hint="One per line" {...text("exclusions")} />
                            <Field label="Best time" placeholder="October to March" {...text("bestTime")} /><TextArea label="Weather" hint="One per line" rows={2} {...text("weather")} />
                            <fieldset><legend className="mb-2 text-sm font-semibold">Interests</legend><div className="flex flex-wrap gap-1.5">{interests.map((i) => { const on = form.interests.includes(i); return <button key={i} type="button" aria-pressed={on} onClick={() => change({ interests: on ? form.interests.filter((x) => x !== i) : [...form.interests, i] })} className={cn("rounded-full border px-2.5 py-1 text-sm", on ? "border-brand bg-brand-soft text-brand" : "border-line text-ink-2 hover:border-brand")}>{i}</button>; })}</div></fieldset>
                            <label className="flex items-center gap-2.5"><input type="checkbox" checked={form.featured} onChange={(e) => change({ featured: e.target.checked })} className="size-4 accent-brand" /> Feature on the home page</label>
                        </div>
                    </Panel>
                    <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-ink-2"><ActionButton fields={{ intent: "delete" }} variant="danger" ask="Delete this trip and its dates for good? This can't be undone.">Delete trip</ActionButton></div>
                </div>
            </div>

            <div className="card sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 px-5 py-3 shadow-lift">
                <p role="status" className={cn("text-sm font-medium", fetcher.data?.error && !busy && !dirty ? "text-bad" : "text-ink-2")}>{busy ? "Saving" : dirty ? "You have unsaved changes" : fetcher.data?.error ?? fetcher.data?.done ?? "No changes yet"}</p>
                <Button onClick={save} busy={busy} disabled={!dirty && !fetcher.data?.error}>Save changes</Button>
            </div>
        </>
    );
}
