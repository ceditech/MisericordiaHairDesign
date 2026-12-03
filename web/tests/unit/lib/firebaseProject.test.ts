import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The app runs on one Firebase project. This keeps the deploy config, the CLI project alias and the code in step,
// and fails if the retired project's name comes back into live config or source.

const PROJECT_ID = "misericordiahairdesign";
const web = resolve(__dirname, "../../..");
const repo = resolve(web, "..");

const yaml = readFileSync(join(web, "apphosting.yaml"), "utf8").replace(/\r\n/g, "\n");
const valueOf = (variable: string) => yaml.match(new RegExp(`- variable: ${variable}\\n\\s+value: "([^"]*)"`))?.[1];

describe("Firebase project in apphosting.yaml", () => {
    it("uses the one project for the web config", () => {
        expect(valueOf("NEXT_PUBLIC_FIREBASE_PROJECT_ID")).toBe(PROJECT_ID);
        expect(valueOf("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN")).toBe(`${PROJECT_ID}.firebaseapp.com`);
        expect(valueOf("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET")).toBe(`${PROJECT_ID}.firebasestorage.app`);
    });

    it("has the web app's id, key, sender id and analytics id", () => {
        expect(valueOf("NEXT_PUBLIC_FIREBASE_APP_ID")).toMatch(/^1:773610322443:web:[0-9a-f]+$/);
        expect(valueOf("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID")).toBe("773610322443");
        expect(valueOf("NEXT_PUBLIC_FIREBASE_API_KEY")).toMatch(/^AIza[\w-]{35}$/);
        expect(valueOf("NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID")).toMatch(/^G-[A-Z0-9]+$/);
    });
});

describe("Firebase CLI project alias", () => {
    const rc = JSON.parse(readFileSync(join(repo, ".firebaserc"), "utf8")) as { projects: Record<string, string> };

    it("points the default and prod aliases at the same project as the deploy config", () => {
        expect(rc.projects.default).toBe(PROJECT_ID);
        expect(rc.projects.prod).toBe(PROJECT_ID);
    });
});

describe("the retired project", () => {
    const RETIRED = /dedesbraids-site|@dedesbraids\.com|dedesbraids\.firebase|dedesbraids\.web\.app/i;

    function files(dir: string): string[] {
        return readdirSync(dir).flatMap((name) => {
            const full = join(dir, name);
            if (statSync(full).isDirectory()) return ["node_modules", ".next", "delivery"].includes(name) ? [] : files(full);
            return /\.(ts|tsx|js|mjs|json|yaml|yml|md)$/.test(name) && name !== "package-lock.json" ? [full] : [];
        });
    }

    it("is not named in live config, source, scripts or the runbook", () => {
        const scanned = [
            ...["app", "components", "src", "scripts", "docs"].flatMap((dir) => files(join(web, dir))),
            join(web, "apphosting.yaml"),
            join(repo, ".firebaserc"),
            join(repo, "firebase.json"),
        ].filter((file) => existsSync(file) && !file.endsWith("firebaseProject.test.ts"));
        const offenders = scanned.filter((file) => RETIRED.test(readFileSync(file, "utf8"))).map((file) => relative(repo, file));
        expect(offenders).toEqual([]);
    });
});
