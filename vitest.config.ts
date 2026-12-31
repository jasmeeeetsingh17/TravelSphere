import { defineConfig } from "vitest/config";

export default defineConfig({
    resolve: { tsconfigPaths: true },
    test: {
        include: ["tests/**/*.test.ts"],
        // Each test file gets its own throwaway in-memory PostgreSQL with the real migrations
        env: { DATABASE_URL: "memory://" },
        testTimeout: 20_000,
        hookTimeout: 40_000,
        maxWorkers: 3,
    },
});
