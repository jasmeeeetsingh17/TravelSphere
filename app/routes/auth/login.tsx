import { Form, Link, data, redirect, useSearchParams } from "react-router";
import { AuthCard } from "~/components/auth-card";
import { Field, Notice, SubmitButton } from "~/components/ui";
import { loginSchema, parse } from "~/lib/validation";
import { authenticate, getUser, safeNext, signIn } from "~/server/auth.server";
import { attempt } from "~/server/errors.server";
import { clientKey, tooMany } from "~/server/rate-limit.server";
import type { Route } from "./+types/login";

export const meta = () => [{ title: "Sign in | TravelSphere" }];

const nextFrom = (request: Request) => safeNext(new URL(request.url).searchParams.get("next"), "/account");

export const loader = ({ request, context }: Route.LoaderArgs) => {
    if (getUser(context)) throw redirect(nextFrom(request));
    return null;
};

export async function action({ request }: Route.ActionArgs) {
    const form = parse(loginSchema, await request.formData());
    if (!form.ok) return data({ errors: form.errors, error: undefined }, { status: 400 });
    if (tooMany(`login:${form.data.email}`, 8) || tooMany(`login-ip:${clientKey(request)}`, 40)) return data({ errors: undefined, error: "Too many attempts. Please wait ten minutes and try again." }, { status: 429 });
    const result = await attempt(() => authenticate(form.data.email, form.data.password));
    if (!result.ok) return data({ errors: undefined, error: result.error }, { status: 401 });
    return signIn(request, result.data.id, nextFrom(request));
}

export default function Login({ actionData }: Route.ComponentProps) {
    const [params] = useSearchParams();
    return (
        <AuthCard title="Welcome back" image="/assets/images/10.jpg">
            {params.has("next") && !actionData && <p className="text-ink-2">Sign in to continue. We'll take you straight back.</p>}
            <Form method="post" className="flex flex-col gap-4" noValidate>
                <Notice>{actionData?.error}</Notice>
                <Field label="Email" name="email" type="email" autoComplete="email" required error={actionData?.errors?.email} />
                <Field label="Password" name="password" type="password" autoComplete="current-password" required error={actionData?.errors?.password} />
                <SubmitButton size="lg">Sign in</SubmitButton>
            </Form>
            <p className="text-ink-2">New here? <Link to={`/register?${params}`} className="font-semibold text-brand hover:underline">Create an account</Link></p>
        </AuthCard>
    );
}
