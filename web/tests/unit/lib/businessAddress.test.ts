import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FULL_ADDRESS, LOCATION, MAP_COORDINATES } from "@/src/content/legal";
import { generateElegantReceiptEmail } from "@/src/lib/email/templates/receiptTemplate";
import { generateShopReceiptEmail, type ShopReceiptOrder } from "@/src/lib/email/templates/shopReceiptTemplate";
import { buildReminderEmail } from "@/src/lib/notifications/emailTemplates";

// The salon's address lives in src/content/legal.ts only. Entry codes and unit numbers are never published: this
// repository is public and the emails can be forwarded.

const root = resolve(__dirname, "../../..");
const SOURCE_DIRS = ["app", "src", "components"];
const LEGAL = join("src", "content", "legal.ts");

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return name === "node_modules" || name === ".next" ? [] : sourceFiles(full);
        return /\.(ts|tsx)$/.test(name) ? [full] : [];
    });
}

function offenders(pattern: RegExp, excluded = new Set<string>()): string[] {
    return SOURCE_DIRS.flatMap((dir) => sourceFiles(join(root, dir)))
        .map((file) => relative(root, file))
        .filter((rel) => !excluded.has(rel) && pattern.test(readFileSync(join(root, rel), "utf8")));
}

const ACCESS_DETAILS = /gate\s*code|near stair|\b(apt|apartment|suite|unit)\.?\s*#?\d/i;

describe("salon address", () => {
    it("is the Commerce Street studio, with the map pin on it", () => {
        expect(FULL_ADDRESS).toBe("1810 Commerce Street, Dallas, TX 75201");
        expect(LOCATION).toBe("Dallas, TX");
        expect(MAP_COORDINATES[0]).toBeCloseTo(32.7805, 3);
        expect(MAP_COORDINATES[1]).toBeCloseTo(-96.796, 3);
    });

    it("has no other location left in pages, components or emails", () => {
        expect(offenders(/\bManor\b|Market Center|75207|Braid Ave/)).toEqual([]);
        expect(offenders(/1810 Commerce/i, new Set([LEGAL]))).toEqual([]);
    });

    it("is published without a gate code or unit number", () => {
        expect(offenders(ACCESS_DETAILS)).toEqual([]);
    });

    it.each(["client", "owner"] as const)("is in the %s booking and shop receipts", (role) => {
        const booking = generateElegantReceiptEmail({ clientName: "Ada", date: "d", time: "t", styleName: "s" }, "b1", role, "$50.00");
        const order: ShopReceiptOrder = {
            customerName: "Ann Lee",
            customerEmail: "ann@example.com",
            customerPhone: "555-1234",
            fulfillmentType: "pickup",
            items: [{ name: "Gel", quantity: 1, priceCents: 500, selectedOptions: null }],
            totals: { subtotalCents: 500, discountCents: 0, taxCents: 41, shippingCents: 0, totalCents: 541 },
        };
        const shop = generateShopReceiptEmail(order, "shop_123e4567-e89b-42d3-a456-426614174000", role);
        for (const html of [booking, shop]) {
            expect(html).toContain(FULL_ADDRESS);
            expect(html).not.toMatch(ACCESS_DETAILS);
        }
    });

    it("is in both versions of the appointment reminder", () => {
        const email = buildReminderEmail({ date: "d", time: "t", clientName: "Ada", styleName: "s" });
        expect(email.text).toContain(FULL_ADDRESS);
        expect(email.html).toContain(FULL_ADDRESS);
    });
});
