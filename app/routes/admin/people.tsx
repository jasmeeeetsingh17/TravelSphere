import { Form, data } from "react-router";
import { Search } from "lucide-react";
import { ActionButton, PageHead, Table, Tabs } from "~/components/admin";
import { Button, Tag } from "~/components/ui";
import { formatWhen, money } from "~/lib/format";
import { requireAdmin } from "~/server/auth.server";
import { attempt, uuidOr404 } from "~/server/errors.server";
import { listUsers, updateUser } from "~/server/reports.server";
import type { Route } from "./+types/people";

const ROLES = ["traveller", "admin"] as const;

export async function loader({ request, context }: Route.LoaderArgs) {
    const p = new URL(request.url).searchParams;
    const q = p.get("q")?.trim().slice(0, 80) || undefined;
    const role = ROLES.find((r) => r === p.get("role"));
    return { people: await listUsers({ q, role }), q, role, me: requireAdmin(context).id };
}

export async function action({ request, context }: Route.ActionArgs) {
    const admin = requireAdmin(context);
    const form = await request.formData();
    const id = uuidOr404(form.get("id"));
    const change = ({ promote: { role: "admin" }, demote: { role: "traveller" }, suspend: { status: "suspended" }, restore: { status: "active" } } as const)[String(form.get("intent"))];
    if (!change) return data({ error: "Unknown action." }, { status: 400 });
    return { error: (await attempt(() => updateUser(id, change, admin.id))).error };
}

export default function People({ loaderData: { people, q, role, me } }: Route.ComponentProps) {
    const to = (r?: string) => `?${new URLSearchParams({ ...(q ? { q } : {}), ...(r ? { role: r } : {}) })}`;
    return (
        <>
            <PageHead title="People" />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs items={[{ to: to(), label: "Everyone", active: !role }, { to: to("traveller"), label: "Travellers", active: role === "traveller" }, { to: to("admin"), label: "Staff", active: role === "admin" }]} />
                <Form role="search" className="flex w-full gap-2 sm:w-auto" key={q}>{role && <input type="hidden" name="role" value={role} />}<input name="q" type="search" defaultValue={q} aria-label="Search people" placeholder="Name, email or phone" className="input sm:w-64" /><Button type="submit" variant="outline" className="px-3.5" aria-label="Search"><Search size={18} /></Button></Form>
            </div>
            <Table head={["Name", "Phone", "Bookings", "Spent", "Joined", "Access", ""]} empty="Nobody matches.">
                {people.map((u) => (
                    <tr key={u.id}>
                        <td><strong className="font-semibold">{u.name}</strong><span className="block text-sm text-ink-3">{u.email}</span></td>
                        <td className="whitespace-nowrap">{u.phone ?? <span className="text-ink-3">Not given</span>}</td><td className="tabular-nums">{u.bookings}</td><td className="tabular-nums">{money(u.spent)}</td><td className="text-sm whitespace-nowrap text-ink-2">{formatWhen(u.createdAt)}</td>
                        <td>{u.status === "suspended" ? <Tag tone="bad">Suspended</Tag> : u.role === "admin" ? <Tag tone="brand">Staff</Tag> : <Tag>Traveller</Tag>}</td>
                        <td>
                            {u.id === me ? <span className="text-sm text-ink-3">You</span> : (
                                <div className="flex flex-wrap justify-end gap-2">
                                    {u.role === "admin" ? <ActionButton fields={{ id: u.id, intent: "demote" }} variant="outline" ask={`Remove staff access from ${u.name}?`}>Remove staff access</ActionButton> : u.status === "active" && <ActionButton fields={{ id: u.id, intent: "promote" }} variant="outline" ask={`Give ${u.name} full access to this admin panel?`}>Make staff</ActionButton>}
                                    {u.status === "active" ? <ActionButton fields={{ id: u.id, intent: "suspend" }} variant="danger" ask={`Suspend ${u.name}? They are signed out at once and can't sign in.`}>Suspend</ActionButton> : <ActionButton fields={{ id: u.id, intent: "restore" }} variant="outline">Restore</ActionButton>}
                                </div>
                            )}
                        </td>
                    </tr>
                ))}
            </Table>
        </>
    );
}
