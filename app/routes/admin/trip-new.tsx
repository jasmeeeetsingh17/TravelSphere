import { Form, data, redirect } from "react-router";
import { PenLine, Sparkles } from "lucide-react";
import { PageHead, Panel } from "~/components/admin";
import { Field, Notice, Select, SubmitButton, TextArea } from "~/components/ui";
import { budgetOptions, groupTypes, indianStates, interests, MONTHS, NOTES_MAX, STATE_IMAGES, TRIP_IMAGES, travelStyles } from "~/constants";
import { requireAdmin } from "~/server/auth.server";
import { aiEnabled, draftTrip, readBrief } from "~/server/ai.server";
import { attempt } from "~/server/errors.server";
import { saveTrip } from "~/server/trips.server";
import type { Route } from "./+types/trip-new";

export const loader = () => ({ ai: aiEnabled() });

/** Both ways of starting a trip save a private draft and open it in the editor. */
export async function action({ request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const form = await request.formData();
    if (form.get("intent") === "ai") {
        const result = await attempt(async () => saveTrip(await draftTrip(readBrief(form)), { adminId: admin.id }));
        return result.ok ? redirect(`/admin/trips/${result.data}?drafted=1`) : data({ intent: "ai", error: result.error }, { status: 400 });
    }
    const title = String(form.get("title") ?? "").trim().slice(0, 120);
    const state = indianStates.find((s) => s === form.get("state"));
    if (title.length < 3 || !state) return data({ intent: "blank", error: "Enter a title of at least 3 characters and pick a state." }, { status: 400 });
    const id = await saveTrip(
        {
            title, state, city: state, description: "", style: travelStyles[0], groupType: groupTypes[0], budget: budgetOptions[1], pricePerPerson: 10_000, imageUrl: STATE_IMAGES[state] ?? TRIP_IMAGES[0],
            interests: [], inclusions: [], exclusions: [], weather: [], bestTime: "", featured: false, days: [{ location: state, activities: [] }],
        },
        { adminId: admin.id }
    );
    return redirect(`/admin/trips/${id}`);
}

const options = (list: readonly string[]) => list.map((o) => <option key={o}>{o}</option>);

export default function NewTrip({ loaderData: { ai }, actionData }: Route.ComponentProps) {
    const error = (intent: string) => <Notice>{actionData?.intent === intent && actionData.error}</Notice>;
    return (
        <>
            <PageHead title="New trip" />
            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr] xl:items-start">
                <Panel title="Draft it with AI" note="Writes the itinerary, price and description. You check and edit everything before it goes live.">
                    <Form method="post" className="flex flex-col gap-4">
                        {error("ai")}
                        {!ai && <Notice tone="warn">Add GEMINI_API_KEY to .env.local and restart to turn this on.</Notice>}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Select label="State" name="state" required><option value="">Choose a state</option>{options(indianStates)}</Select>
                            <Field label="Days" name="days" type="number" min={1} max={14} defaultValue={5} required />
                            <Select label="Style" name="style">{options(travelStyles)}</Select>
                            <Select label="Best for" name="group">{options(groupTypes)}</Select>
                            <Select label="Budget" name="budget" defaultValue="Mid-range">{options(budgetOptions)}</Select>
                            <Select label="Month" name="month"><option value="">Any month</option>{options(MONTHS)}</Select>
                        </div>
                        <fieldset><legend className="mb-2 text-sm font-semibold">Interests</legend><div className="flex flex-wrap gap-2">{interests.map((i) => <label key={i} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand"><input type="checkbox" name="interests" value={i} className="sr-only" />{i}</label>)}</div></fieldset>
                        <TextArea label="Notes for the plan (optional)" name="notes" maxLength={NOTES_MAX} placeholder="Include a cooking class, avoid night drives" />
                        <SubmitButton name="intent" value="ai" disabled={!ai} className="self-start"><Sparkles size={17} aria-hidden /> Write a draft</SubmitButton>
                        <p className="text-sm text-ink-3">This can take up to 45 seconds.</p>
                    </Form>
                </Panel>
                <Panel title="Start from scratch">
                    <Form method="post" className="flex flex-col gap-4">{error("blank")}<Field label="Title" name="title" required maxLength={120} /><Select label="State" name="state" required><option value="">Choose a state</option>{options(indianStates)}</Select><SubmitButton name="intent" value="blank" variant="outline" className="self-start"><PenLine size={17} aria-hidden /> Open the editor</SubmitButton></Form>
                </Panel>
            </div>
        </>
    );
}
