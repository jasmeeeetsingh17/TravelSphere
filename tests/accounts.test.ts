import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/db/client.server";
import { sessions, users } from "~/db/schema";
import { loginSchema, parse, registerSchema } from "~/lib/validation";
import { authenticate, changePassword, registerUser, safeNext, startSession, userFromToken } from "~/server/auth.server";
import { listUsers, updateUser } from "~/server/reports.server";
import { makeUser } from "./helpers";

describe("passwords and sessions", () => {
    it("signs in with the right password only, with the same message for unknown emails", async () => {
        const user = await makeUser();
        expect((await authenticate(user.email, "correct horse")).id).toBe(user.id);
        await expect(authenticate(user.email, "wrong")).rejects.toThrow("don't match");
        await expect(authenticate("nobody@example.test", "wrong")).rejects.toThrow("don't match");
        expect(user.passwordHash).not.toContain("correct horse");
    });

    it("rejects a second account with the same email", async () => {
        const user = await makeUser();
        await expect(registerUser({ name: "Copy", email: user.email, password: "another one" })).rejects.toThrow("already exists");
    });

    it("stores only a hash of the session token and honours expiry", async () => {
        const user = await makeUser();
        const token = await startSession(user.id, "test");
        const [row] = await db.select().from(sessions).where(eq(sessions.userId, user.id));
        expect(row.id).not.toBe(token);
        expect((await userFromToken(token))?.id).toBe(user.id);
        expect(await userFromToken(row.id)).toBeNull();
        await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.id, row.id));
        expect(await userFromToken(token)).toBeNull();
    });

    it("changing the password signs out other devices", async () => {
        const user = await makeUser();
        const [here, other] = [await startSession(user.id, "a"), await startSession(user.id, "b")];
        const me = (await userFromToken(here))!;
        await expect(changePassword(me, "wrong", "new password")).rejects.toThrow("not right");
        await changePassword(me, "correct horse", "new password");
        expect(await userFromToken(here)).not.toBeNull();
        expect(await userFromToken(other)).toBeNull();
    });
});

describe("admin control of accounts", () => {
    it("suspending someone ends their sessions at once", async () => {
        const [admin, user] = [await makeUser("admin"), await makeUser()];
        const token = await startSession(user.id, null);
        await updateUser(user.id, { status: "suspended" }, admin.id);
        expect(await userFromToken(token)).toBeNull();
        await expect(authenticate(user.email, "correct horse")).rejects.toThrow("suspended");
    });

    it("an admin cannot change their own access", async () => {
        const admin = await makeUser("admin");
        await expect(updateUser(admin.id, { role: "traveller" }, admin.id)).rejects.toThrow("your own access");
    });

    it("never sends password hashes to the people page", async () => {
        await makeUser();
        expect(JSON.stringify(await listUsers({}))).not.toContain("assword");
    });
});

describe("input checks", () => {
    it("cannot register as an admin by adding a role to the form", async () => {
        const result = parse(registerSchema, { name: "Eve", email: "EVE@example.test ", password: "long enough", role: "admin" });
        expect(result).toEqual({ ok: true, data: { name: "Eve", email: "eve@example.test", password: "long enough" } });
        if (result.ok) await registerUser(result.data);
        expect((await db.select().from(users).where(eq(users.email, "eve@example.test")))[0].role).toBe("traveller");
    });

    it("reports one message per field", () => {
        expect(parse(loginSchema, { email: "nope", password: "" })).toEqual({ ok: false, errors: { email: "Enter a valid email address.", password: "Enter your password." } });
    });

    it("only follows redirects on this site", () => {
        expect(safeNext("/account?tab=1", "/")).toBe("/account?tab=1");
        for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", null]) expect(safeNext(bad, "/")).toBe("/");
    });
});
