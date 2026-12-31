/** An expected problem (sold out, not allowed...). The message is safe to show to the person using the app. */
export class AppError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
    }
}

/** Runs a change and turns an AppError into `{ error }` for the form. Real bugs still surface. */
export async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; data: T; error?: undefined } | { ok: false; error: string }> {
    try {
        return { ok: true, data: await work() };
    } catch (error) {
        if (error instanceof AppError) return { ok: false, error: error.message };
        throw error;
    }
}

/** True for PostgreSQL "unique value already exists". Drizzle wraps the driver error, so look inside too. */
export const isUniqueViolation = (error: unknown): boolean => {
    const e = error as { code?: string; cause?: unknown } | null;
    return Boolean(e && (e.code === "23505" || (e.cause && isUniqueViolation(e.cause))));
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids come from URLs and forms. Reject anything malformed before PostgreSQL throws on it. */
export const uuidOr404 = (id: unknown): string => {
    if (typeof id === "string" && UUID.test(id)) return id;
    throw new Response("Not found", { status: 404 });
};
