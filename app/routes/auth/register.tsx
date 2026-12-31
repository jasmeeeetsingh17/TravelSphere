import { Form, Link, data, redirect, useSearchParams } from "react-router";
import { AuthCard } from "~/components/auth-card";
import { Field, Notice, SubmitButton } from "~/components/ui";
import { parse, registerSchema } from "~/lib/validation";
import { getUser, registerUser, safeNext, signIn } from "~/server/auth.server";
import { attempt } from "~/server/errors.server";
import { clientKey, tooMany } from "~/server/rate-limit.server";
import type { Route } from "./+types/register";

export const meta = () => [{ title: "Create an account | TravelSphere" }];

const nextFrom = (request: Request) => safeNext(new URL(request.url).searchParams.get("next"), "/account");

export const loader = ({ request, context }: Route.LoaderArgs) => {
    if (getUser(context)) throw redirect(nextFrom(request));
    return null;
};

export async function action({ request }: Route.ActionArgs) {
    const form = parse(registerSchema, await request.formData());
    if (!form.ok) return data({ errors: form.errors, error: undefined }, { status: 400 });
    if (tooMany(`register:${clientKey(request)}`, 10)) return data({ errors: undefined, error: "Too many new accounts from here. Please try again in ten minutes." }, { status: 429 });
    const result = await attempt(() => registerUser(form.data));
    if (!result.ok) return data({ errors: undefined, error: result.error }, { status: 409 });
    return signIn(request, result.data.id, nextFrom(request));
}

export default function Register({ actionData }: Route.ComponentProps) {
    const [params] = useSearchParams();
    const errors = actionData?.errors;
    return (
        <AuthCard title="Create your account" image="/assets/images/11.jpg">
            <Form method="post" className="flex flex-col gap-4" noValidate>
                <Notice>{actionData?.error}</Notice>
                <Field label="Full name" name="name" autoComplete="name" required error={errors?.name} />
                <Field label="Email" name="email" type="email" autoComplete="email" required error={errors?.email} />
                <Field label="Password" name="password" type="password" autoComplete="new-password" required hint="At least 8 characters." error={errors?.password} />
                <SubmitButton size="lg">Create account</SubmitButton>
            </Form>
            <p className="text-ink-2">Already have one? <Link to={`/login?${params}`} className="font-semibold text-brand hover:underline">Sign in</Link></p>
        </AuthCard>
    );
}
