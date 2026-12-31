/**
 * The database connection.
 *
 *  - DATABASE_URL set      -> that PostgreSQL server (Neon, Supabase, RDS, your own)
 *  - DATABASE_URL not set  -> PGlite: real PostgreSQL running inside Node, saved in ./.data/postgres
 *  - DATABASE_URL=memory:// -> a throwaway database, used by the tests
 *
 * The schema, migrations and queries are identical in all three.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;
/** A transaction has the same query methods as the database itself. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const MIGRATIONS = resolve("drizzle");

/** PGlite allows one process at a time; a second one would corrupt the files, so refuse to start it. */
function lockDataDir(dir: string) {
    const lock = `${dir}.lock`;
    if (existsSync(lock)) {
        const pid = Number(readFileSync(lock, "utf8"));
        let alive = false;
        try {
            if (pid && pid !== process.pid) {
                process.kill(pid, 0);
                alive = true;
            }
        } catch {
            // the process that held the lock has gone
        }
        if (alive) throw new Error(`The local database is already in use by process ${pid}. Stop "npm run dev" (or the other script) and try again.`);
    }
    writeFileSync(lock, String(process.pid));
    process.once("exit", () => rmSync(lock, { force: true }));
}

async function connect(): Promise<Db> {
    const url = process.env.DATABASE_URL?.trim();

    if (url && url !== "memory://") {
        const { default: postgres } = await import("postgres");
        const { drizzle } = await import("drizzle-orm/postgres-js");
        // Both drivers share Drizzle's query API; only the type parameter differs.
        return drizzle(postgres(url, { max: 10 }), { schema }) as unknown as Db;
    }

    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");

    let client;
    if (url) {
        client = new PGlite();
    } else {
        const dir = resolve(".data/postgres");
        mkdirSync(dir, { recursive: true });
        lockDataDir(dir);
        client = new PGlite(dir);
    }
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return db;
}

// Kept on globalThis so Vite's hot reload reuses the connection instead of opening another
const store = globalThis as typeof globalThis & { __travelsphereDb?: Promise<Db> };

export const db: Db = await (store.__travelsphereDb ??= connect());
