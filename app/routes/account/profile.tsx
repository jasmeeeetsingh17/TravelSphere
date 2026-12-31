import { eq } from "drizzle-orm";
import { Form, data } from "react-router";
import { MonitorSmartphone } from "lucide-react";
import { Field, Notice, SubmitButton, Tag } from "~/components/ui";
import { db } from "~/db/client.server";
import { users } from "~/db/schema";
import { formatWhen } from "~/lib/format";
import { useUser } from "~/lib/use-user";
import { parse, passwordSchema, profileSchema } from "~/lib/validation";
import { changePassword, listSessions, requireUser, signOutOthers } from "~/server/auth.server";
import { attempt } from "~/server/errors.server";
import type { Route } from "./+types/profile";

export const meta = () => [{ title: "Profile | TravelSphere" }];

/** "Chrome on Windows" from a browser's long identification text. */
const device = (ua: string | null) => {
    const find = (list: [RegExp, string][]) => list.find(([test]) => test.test(ua ?? ""))?.[1];
    const browser = find([[/Edg\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\//, "Firefox"], [/Chrome\//, "Chrome"], [/Safari\//, "Safari"]]) ?? "A browser";
    const system = find([[/Android/, "Android"], [/iPhone|iPad/, "iPhone or iPad"], [/Windows/, "Windows"], [/Mac OS/, "Mac"], [/Linux/, "Linux"]]);
    return system ? `${browser} on ${system}` : browser;
};

export async function loader({ request, context }: Route.LoaderArgs) {
    const user = requireUser(request, context);
    return { sessions: (await listSessions(user.id)).map((s, key) => ({ key, device: device(s.userAgent), since: s.createdAt, current: s.id === user.sessionId })) };
}

export async function action({ request, context }: Route.ActionArgs) {
    const user = requireUser(request, context);
    const form = await request.formData();
    const intent = String(form.get("intent"));
    const reply = (r: { done?: string; error?: string; errors?: Record<string, string> }, status = 200) => data({ intent, done: r.done, error: r.error, errors: r.errors }, { status });

    if (intent === "devices") {
        await signOutOthers(user);
        return reply({ done: "Every other device is signed out." });
    }
    if (intent === "password") {
        const p = parse(passwordSchema, form);
        if (!p.ok) return reply({ errors: p.errors }, 400);
        const result = await attempt(() => changePassword(user, p.data.current, p.data.password));
        return reply(result.ok ? { done: "Password changed. Other devices are signed out." } : { error: result.error }, result.ok ? 200 : 400);
    }
    const p = parse(profileSchema, form);
    if (!p.ok) return reply({ errors: p.errors }, 400);
    await db.update(users).set(p.data).where(eq(users.id, user.id));
    return reply({ done: "Profile saved." });
}

export default function Profile({ loaderData: { sessions }, actionData }: Route.ComponentProps) {
    const user = useUser()!;
    const result = (intent: string) => (actionData?.intent === intent ? actionData : undefined);
    const card = "card flex flex-col gap-4 p-5 sm:p-7";
    const messages = (intent: string) => <><Notice tone="good">{result(intent)?.done}</Notice><Notice>{result(intent)?.error}</Notice></>;
    return (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <h1 className="sr-only">Profile</h1>
            <Form method="post" className={card} noValidate>
                <h2 className="text-2xl font-semibold">Your details</h2>
                {messages("profile")}
                <Field label="Full name" name="name" autoComplete="name" defaultValue={user.name} error={result("profile")?.errors?.name} />
                <Field label="Email" value={user.email} readOnly hint="Your email is your sign-in and can't be changed here." />
                <Field label="Phone" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone ?? ""} hint="Filled in for you when you book." error={result("profile")?.errors?.phone} />
                <SubmitButton name="intent" value="profile" className="self-start">Save details</SubmitButton>
            </Form>
            <Form method="post" className={card} noValidate key={result("password")?.done}>
                <h2 className="text-2xl font-semibold">Password</h2>
                {messages("password")}
                <Field label="Current password" name="current" type="password" autoComplete="current-password" error={result("password")?.errors?.current} />
                <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters." error={result("password")?.errors?.password} />
                <SubmitButton name="intent" value="password" className="self-start">Change password</SubmitButton>
            </Form>
            <Form method="post" className={`${card} lg:col-span-2`}>
                <h2 className="text-2xl font-semibold">Where you're signed in</h2>
                {messages("devices")}
                <ul className="divide-y divide-line">
                    {sessions.map((s) => <li key={s.key} className="flex items-center gap-3 py-3"><MonitorSmartphone size={20} className="text-ink-3" aria-hidden /><span className="flex-1">{s.device}<span className="block text-sm text-ink-3">Since {formatWhen(s.since, true)}</span></span>{s.current && <Tag tone="good">This device</Tag>}</li>)}
                </ul>
                {sessions.length > 1 && <SubmitButton name="intent" value="devices" variant="outline" className="self-start">Sign out other devices</SubmitButton>}
            </Form>
        </div>
    );
}
