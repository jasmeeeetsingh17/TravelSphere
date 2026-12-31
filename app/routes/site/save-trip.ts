import { requireUser } from "~/server/auth.server";
import { uuidOr404 } from "~/server/errors.server";
import { setSaved } from "~/server/trips.server";
import type { Route } from "./+types/save-trip";

/** Target of the heart button. */
export async function action({ request, context }: Route.ActionArgs) {
    const user = requireUser(request, context);
    const form = await request.formData();
    await setSaved(user.id, uuidOr404(form.get("tripId")), form.get("saved") === "true");
    return { ok: true };
}
