import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_APP_URL } from "@/src/lib/config/appUrl";

// Guards the production deploy config. The Gmail sign-in redirect must point at the production domain and the callback
// route the app serves, and it must also be registered on the Google OAuth client (Google Cloud Console), or
// "Connect Gmail" on the owner dashboard stops working.

const yaml = readFileSync(resolve(__dirname, "../../../apphosting.yaml"), "utf8").replace(/\r\n/g, "\n");
const valueOf = (variable: string) => yaml.match(new RegExp(`- variable: ${variable}\\n\\s+value: "([^"]*)"`))?.[1];

describe("apphosting.yaml", () => {
    it("sends the Gmail sign-in redirect to the production domain's callback route", () => {
        expect(valueOf("GOOGLE_REDIRECT_URI")).toBe(`${DEFAULT_APP_URL}/api/admin/email/callback`);
    });

    it("the callback route exists in the app", () => {
        const route = resolve(__dirname, "../../../app/api/admin/email/callback/route.ts");
        expect(readFileSync(route, "utf8")).toContain("export async function GET");
    });

    it("keeps secrets out of plain values", () => {
        for (const secretName of ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "FIREBASE_SERVICE_ACCOUNT_KEY", "GOOGLE_CLIENT_SECRET", "CRON_SECRET"]) {
            expect(valueOf(secretName), secretName).toBeUndefined();
            expect(yaml).toMatch(new RegExp(`- variable: ${secretName}\\n\\s+secret: `));
        }
    });

    it("pins every secret to a version, so a rotation is a reviewed change", () => {
        const bindings = Array.from(yaml.matchAll(/- variable: (\w+)\n\s+secret: (\S+)/g));
        expect(bindings.length).toBeGreaterThan(0);
        for (const [, variable, secret] of bindings) expect(secret, variable).toMatch(/^[A-Z0-9_]+@\d+$/);
    });

    it("binds CRON_SECRET, which the scheduled reminders call needs (create the secret before rolling this out)", () => {
        expect(yaml).toMatch(/- variable: CRON_SECRET\n\s+secret: CRON_SECRET@\d+/);
    });

    it("states the PayPal mode explicitly, and switches PayPal and Stripe's public key together", () => {
        const mode = valueOf("PAYPAL_MODE");
        expect(["sandbox", "live"]).toContain(mode);
        const publishable = valueOf("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") ?? "";
        expect(publishable.startsWith(mode === "live" ? "pk_live_" : "pk_test_"), `PAYPAL_MODE=${mode} with ${publishable.slice(0, 8)}...`).toBe(true);
    });

    it("does not use the publishable key of the retired Stripe account (TCwm...)", () => {
        // Stripe publishable keys embed the account id: pk_test_51<account id suffix>.
        const publishable = valueOf("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") ?? "";
        expect(publishable).not.toMatch(/^pk_(test|live)_51TCwm/);
    });
});
