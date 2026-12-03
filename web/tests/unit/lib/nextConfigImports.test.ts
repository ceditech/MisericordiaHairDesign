import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Firebase App Hosting replaces next.config.ts with its own version while it builds the app. `next build` then type
// checks every .ts file, tests included, so any file that imports next.config fails with
// "Module '/workspace/web/next.config' has no default export" and the rollout stops (it happened on the first rollout).
// Read next.config.ts as text instead of importing it.

const web = resolve(__dirname, "../../..");
const IMPORT_OF_CONFIG = /(?:from\s+|import\(\s*|require\(\s*)["'][^"']*next\.config(?:\.\w+)?["']/;

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return ["node_modules", ".next"].includes(name) ? [] : sources(full);
        return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [full] : [];
    });
}

describe("next.config.ts", () => {
    it("is not imported by any source, script or test file", () => {
        const offenders = sources(web)
            .filter((file) => !file.endsWith("nextConfigImports.test.ts") && !/[\\/]next\.config\.\w+$/.test(file))
            .filter((file) => IMPORT_OF_CONFIG.test(readFileSync(file, "utf8")))
            .map((file) => relative(web, file));
        expect(offenders).toEqual([]);
    });
});
