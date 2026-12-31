import { Form, data, redirect } from "react-router";
import { Field, Notice, SubmitButton } from "~/components/ui";
import { loginSchema, parse } from "~/lib/validation";
import { authenticate, getUser, signIn } from "~/server/auth.server";
import { AppError, attempt } from "~/server/errors.server";
import { clientKey, tooMany } from "~/server/rate-limit.server";
import type { Route } from "./+types/admin-login";

export const meta = () => [{ title: "Staff sign-in | TravelSphere" }, { name: "robots", content: "noindex" }];

export const loader = ({ context }: Route.LoaderArgs) => {
    if (getUser(context)?.role === "admin") throw redirect("/admin");
    return null;
};

export async function action({ request }: Route.ActionArgs) {
    const form = parse(loginSchema, await request.formData());
    if (!form.ok) return data({ errors: form.errors, error: undefined }, { status: 400 });
    if (tooMany(`login:${form.data.email}`, 8) || tooMany(`login-ip:${clientKey(request)}`, 40)) return data({ errors: undefined, error: "Too many attempts. Please wait ten minutes and try again." }, { status: 429 });
    const result = await attempt(async () => {
        const user = await authenticate(form.data.email, form.data.password);
        if (user.role !== "admin") throw new AppError("This account doesn't have staff access.", 403);
        return user;
    });
    if (!result.ok) return data({ errors: undefined, error: result.error }, { status: 401 });
    return signIn(request, result.data.id, "/admin");
}

export default function AdminLogin({ actionData }: Route.ComponentProps) {
    return (
        <main className="on-night grid min-h-dvh place-items-center bg-night px-4 py-10">
            <div className="card flex w-full max-w-md flex-col gap-5 p-6 sm:p-9">
                <img src="/assets/icons/logo.svg" alt="" className="size-10" />
                <div><h1 className="text-3xl font-semibold">Staff sign-in</h1><p className="mt-1 text-ink-2">For the TravelSphere team. Travellers sign in on the <a href="/login" className="font-semibold text-brand hover:underline">main site</a>.</p></div>
                <Form method="post" className="flex flex-col gap-4" noValidate>
                    <Notice>{actionData?.error}</Notice>
                    <Field label="Email" name="email" type="email" autoComplete="email" required error={actionData?.errors?.email} />
                    <Field label="Password" name="password" type="password" autoComplete="current-password" required error={actionData?.errors?.password} />
                    <SubmitButton size="lg">Open the admin panel</SubmitButton>
                </Form>
            </div>
        </main>
    );
}
