import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The live database is production. Demo ("seed") bookings, shop orders and customers were injected into it by a
// dashboard button ("Inject Seed Samples" -> POST /api/admin/seed) and scripts/run-seed.ts. The same run also
// rewrote the real product catalog from built-in data, undoing owner edits. Demo data was removed before launch;
// nothing in the app may be able to write it again.

const web = resolve(__dirname, "../../..");
const SCANNED = ["app", "src", "scripts", "data"];
const DEMO_WRITERS = [/seedDashboardData/, /seed-dashboard/, /\/api\/admin\/seed\b/, /isSeedData\s*:\s*true/];

function sources(dir: string): string[] {
    if (!existsSync(dir)) return [];
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return ["node_modules", ".next"].includes(name) ? [] : sources(full);
        return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [full] : [];
    });
}

describe("demo data cannot be injected into the live database", () => {
    it("has no seed API route", () => {
        expect(existsSync(join(web, "app/api/admin/seed"))).toBe(false);
    });

    it("has no dashboard seed script", () => {
        expect(existsSync(join(web, "scripts/run-seed.ts"))).toBe(false);
    });

    it("no app, library, script or data file writes demo records or calls the seeder", () => {
        const offenders = SCANNED.flatMap((dir) => sources(join(web, dir)))
            .filter((file) => {
                const text = readFileSync(file, "utf8");
                return DEMO_WRITERS.some((pattern) => pattern.test(text));
            })
            .map((file) => relative(web, file).replace(/\\/g, "/"));
        expect(offenders).toEqual([]);
    });
});
