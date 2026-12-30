import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// /payment was a design mock-up that showed a made-up "Booking Confirmed!" appointment to anyone who opened it.
// The real confirmation page is /booking/success.

const web = resolve(__dirname, "../../..");

describe("mock-up pages", () => {
    it("does not serve a made-up confirmation at /payment", () => {
        expect(existsSync(resolve(web, "app/payment"))).toBe(false);
        expect(existsSync(resolve(web, "app/booking/success/page.tsx"))).toBe(true);
    });
});
