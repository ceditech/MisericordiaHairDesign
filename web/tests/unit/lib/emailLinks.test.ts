import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Links built from the app URL (in emails and account invitations) must open a page the app really has.
// The owner's receipt once linked to /owner/dashboard, which returned 404.

const root = resolve(__dirname, "../../..");
const LINK = /\$\{(?:getAppUrl\(\)|appUrl)\}(\/[A-Za-z0-9/_-]*)/g;

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return sources(full);
        return /\.(ts|tsx)$/.test(name) ? [full] : [];
    });
}

const links = ["app", "src"].flatMap((dir) =>
    sources(join(root, dir)).flatMap((file) =>
        Array.from(readFileSync(file, "utf8").matchAll(LINK), (match) => ({ file: relative(root, file), path: match[1] }))
    )
);

describe("links built from the app URL", () => {
    it("are found by this test (guards against the pattern going stale)", () => {
        expect(links.map((l) => l.path)).toEqual(expect.arrayContaining(["/contact", "/policies", "/login", "/owner"]));
    });

    it("each point at a page that exists", () => {
        const broken = links.filter((l) => !existsSync(join(root, "app", l.path, "page.tsx"))).map((l) => `${l.file}: ${l.path}`);
        expect(broken).toEqual([]);
    });
});
