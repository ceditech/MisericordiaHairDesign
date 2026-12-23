// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { clearDraft, loadDraft, saveDraft, sanitizeDraftForPersistence, DRAFT_KEY, type BookingDraft } from "@/src/lib/bookingDraft";
import { forgetBookingPassword, heldBookingPassword, holdBookingPassword } from "@/src/lib/bookings/bookingPassword";

// The password typed while booking must never be written to browser storage.

const draft: BookingDraft = { currentStep: 3, date: "2026-12-01", time: "10:00 AM", name: "Jane", email: "jane@example.com", phone: "5551234567", notes: "" };
const raw = () => sessionStorage.getItem(DRAFT_KEY) ?? "";

beforeEach(() => {
    sessionStorage.clear();
    forgetBookingPassword();
});

describe("booking password and the saved draft", () => {
    it("is never written, even when a caller passes it", () => {
        saveDraft({ ...draft, password: "plaintext-secret" } as BookingDraft);
        expect(raw()).not.toContain("plaintext-secret");
        expect(JSON.parse(raw())).not.toHaveProperty("password");
    });

    it("is removed from a draft saved by the older page, and kept in memory", () => {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, password: "old-secret" }));
        const loaded = loadDraft();

        expect(raw()).not.toContain("old-secret");
        expect(loaded).not.toHaveProperty("password");
        expect(loaded?.passwordEntered).toBe(true);
        expect(heldBookingPassword()).toBe("old-secret");
    });

    it("drops an empty password from an older draft without claiming one was typed", () => {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, password: "" }));
        expect(loadDraft()?.passwordEntered).toBeFalsy();
        expect(JSON.parse(raw())).not.toHaveProperty("password");
    });

    it("is forgotten when the draft is cleared", () => {
        holdBookingPassword("secret-pass");
        clearDraft();
        expect(heldBookingPassword()).toBe("");
    });

    it("does not send the 'a password was typed' note to Firestore", () => {
        expect(sanitizeDraftForPersistence({ ...draft, passwordEntered: true })).not.toHaveProperty("passwordEntered");
    });
});
