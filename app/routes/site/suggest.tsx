import { Form, data } from "react-router";
import { TripCard } from "~/components/trip-card";
import { Notice, Select, SubmitButton, TextArea } from "~/components/ui";
import { budgetOptions, indianStates, MONTHS, NOTES_MAX, travellerGroups, travelStyles, TRIP_LENGTHS } from "~/constants";
import { getUser } from "~/server/auth.server";
import { readSuggestForm, suggestTrips } from "~/server/ai.server";
import { clientKey, tooMany } from "~/server/rate-limit.server";
import { listTrips, savedTripIds } from "~/server/trips.server";
import type { Route } from "./+types/suggest";

export const meta = () => [{ title: "Help me choose a trip | TravelSphere" }];

export async function action({ request, context }: Route.ActionArgs) {
    if (tooMany(`suggest:${clientKey(request)}`, 15, 60 * 60_000)) return data({ error: "That's a lot of requests in one hour. Please try again a little later.", picks: null }, { status: 429 });
    const { picks, source } = await suggestTrips(readSuggestForm(Object.fromEntries(await request.formData())));
    const user = getUser(context);
    const [{ trips }, saved] = await Promise.all([listTrips({}, { ids: picks.map((p) => p.id) }), user ? savedTripIds(user.id) : ([] as string[])]);
    return { error: null, source, saved, picks: picks.flatMap((p) => { const trip = trips.find((t) => t.id === p.id); return trip ? [{ trip, reason: p.reason }] : []; }) };
}

const options = (list: readonly string[]) => list.map((o) => <option key={o}>{o}</option>);

export default function Suggest({ actionData }: Route.ComponentProps) {
    return (
        <div className="wrapper grid gap-10 py-10 lg:grid-cols-[24rem_1fr] lg:items-start">
            <div className="flex flex-col gap-6">
                <header><h1 className="text-4xl font-semibold sm:text-5xl">Help me choose</h1><p className="mt-3 text-ink-2">Tell us what you know so far and leave the rest. You'll get three trips that fit, with the reason for each.</p></header>
                <Form method="post" className="card flex flex-col gap-4 p-5">
                    <Select label="Where" name="state"><option value="">Anywhere in India</option>{options(indianStates)}</Select>
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Who's going" name="group"><option value="">Anyone</option>{options(travellerGroups)}</Select>
                        <Select label="When" name="month"><option value="">Not sure</option>{options(MONTHS)}</Select>
                        <Select label="Budget" name="budget"><option value="">Any</option>{options(budgetOptions)}</Select>
                        <Select label="Length" name="length"><option value="">Any</option>{Object.entries(TRIP_LENGTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                    </div>
                    <Select label="Style" name="style"><option value="">Any style</option>{options(travelStyles)}</Select>
                    <TextArea label="Anything else?" name="notes" maxLength={NOTES_MAX} placeholder="Easy walks, good food, no long drives" />
                    <SubmitButton size="lg">Find my trips</SubmitButton>
                </Form>
            </div>
            <section aria-live="polite">
                {actionData?.error && <Notice>{actionData.error}</Notice>}
                {actionData?.picks ? (
                    <ol className="flex flex-col gap-6">
                        {actionData.picks.map(({ trip, reason }) => (
                            <li key={trip.id} className="grid gap-4 sm:grid-cols-[18rem_1fr] sm:items-center">
                                <TripCard trip={trip} saved={actionData.saved.includes(trip.id)} />
                                <p className="max-w-md text-lg leading-8">{reason}</p>
                            </li>
                        ))}
                        <li className="text-sm text-ink-3">{actionData.source === "gemini" ? "Chosen by Google Gemini from our current trips." : "Matched to your answers from our current trips."}</li>
                    </ol>
                ) : !actionData?.error && (
                    <img src="/assets/images/14.jpg" alt="" className="hidden h-[34rem] w-full rounded-2xl object-cover lg:block" />
                )}
            </section>
        </div>
    );
}
