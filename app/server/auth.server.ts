/**
 * Accounts and sessions.
 *  - Passwords are hashed with scrypt and a random salt.
 *  - The browser holds a random token in an httpOnly cookie; the database holds only its SHA-256 hash.
 *  - Role and status are read from the database on every request, so suspending someone works at once.
 */
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import { createContext, createCookie, redirect, type RouterContextProvider } from "react-router";
import { db } from "~/db/client.server";
import { sessions, users, type User } from "~/db/schema";
import { AppError, isUniqueViolation } from "./errors.server";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const SESSION_DAYS = 30;

export type SessionUser = Pick<User, "id" | "name" | "email" | "phone" | "role"> & { sessionId: string };

/* ---------------- Passwords ---------------- */

export async function hashPassword(password: string) {
    const salt = randomBytes(16);
    return `${salt.toString("hex")}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
    const [salt, hash] = stored.split(":");
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, "hex");
    const actual = await scrypt(password, Buffer.from(salt, "hex"), 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
}

let decoy: Promise<string> | undefined;

/** Checks an email and password. An unknown email takes as long as a wrong password, so neither can be guessed. */
export async function authenticate(email: string, password: string): Promise<User> {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const valid = await verifyPassword(password, user?.passwordHash ?? (await (decoy ??= hashPassword("not a real password"))));
    if (!user || !valid) throw new AppError("That email and password don't match.", 401);
    if (user.status === "suspended") throw new AppError("This account is suspended. Please contact us.", 403);
    return user;
}

export async function registerUser(input: { name: string; email: string; password: string; role?: User["role"] }): Promise<User> {
    const { password, ...rest } = input;
    try {
        const [user] = await db.insert(users).values({ ...rest, passwordHash: await hashPassword(password) }).returning();
        return user;
    } catch (error) {
        if (isUniqueViolation(error)) throw new AppError("An account with this email already exists. Sign in instead.", 409);
        throw error;
    }
}

/** Changes the password and signs out every other device. */
export async function changePassword(user: SessionUser, current: string, next: string) {
    const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id));
    if (!row || !(await verifyPassword(current, row.hash))) throw new AppError("Your current password is not right.");
    await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
    await signOutOthers(user);
}

/* ---------------- Sessions ---------------- */

const cookie = createCookie("ts_session", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
});

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Starts a session and returns the raw token for the cookie. */
export async function startSession(userId: string, userAgent: string | null) {
    const token = randomBytes(32).toString("base64url");
    await db.delete(sessions).where(lt(sessions.expiresAt, new Date())); // tidy up old sessions
    await db.insert(sessions).values({ id: hashToken(token), userId, userAgent: userAgent?.slice(0, 300), expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) });
    return token;
}

export async function userFromToken(token: string): Promise<SessionUser | null> {
    const id = hashToken(token);
    const [row] = await db
        .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role, sessionId: sessions.id })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date()), eq(users.status, "active")))
        .limit(1);
    return row ?? null;
}

/** Signs a user in and sends them on. */
export async function signIn(request: Request, userId: string, to: string) {
    const token = await startSession(userId, request.headers.get("user-agent"));
    return redirect(to, { headers: { "Set-Cookie": await cookie.serialize(token) } });
}

export async function signOut(user: SessionUser | null) {
    if (user) await db.delete(sessions).where(eq(sessions.id, user.sessionId));
    return redirect("/", { headers: { "Set-Cookie": await cookie.serialize("", { maxAge: 0 }) } });
}

export const listSessions = (userId: string) =>
    db
        .select({ id: sessions.id, userAgent: sessions.userAgent, createdAt: sessions.createdAt })
        .from(sessions)
        .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
        .orderBy(desc(sessions.createdAt));

export const signOutOthers = (user: SessionUser) => db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, user.sessionId)));

/* ---------------- Guards ---------------- */

const userContext = createContext<SessionUser | null>(null);
type Ctx = Readonly<RouterContextProvider>;

/** Root middleware: finds the signed-in user once per request. */
export async function loadUser(request: Request, context: Ctx) {
    const token = await cookie.parse(request.headers.get("Cookie"));
    context.set(userContext, typeof token === "string" && token ? await userFromToken(token) : null);
}

export const getUser = (context: Ctx) => context.get(userContext);

export function requireUser(request: Request, context: Ctx): SessionUser {
    const user = getUser(context);
    if (user) return user;
    const { pathname, search } = new URL(request.url);
    // After signing in, a form post goes back to the page rather than replaying the post
    throw redirect(`/login?next=${encodeURIComponent(pathname + (request.method === "GET" ? search : ""))}`);
}

export function requireAdmin(context: Ctx): SessionUser {
    const user = getUser(context);
    if (!user) throw redirect("/admin/login");
    if (user.role !== "admin") throw new Response("This area is for TravelSphere staff.", { status: 403 });
    return user;
}

/** Only allows paths on this site, so ?next= can't send someone to another website after signing in. */
export function safeNext(next: unknown, fallback: string) {
    if (typeof next !== "string" || !next.startsWith("/")) return fallback;
    try {
        const url = new URL(next, "http://app.invalid");
        return url.origin === "http://app.invalid" ? url.pathname + url.search : fallback;
    } catch {
        return fallback;
    }
}
