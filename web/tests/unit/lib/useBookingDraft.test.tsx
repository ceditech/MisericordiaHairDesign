// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useState, useRef, StrictMode } from "react";
import type { BraidStyle } from "@/src/lib/styles";
import { useBookingDraft, EMPTY_BOOKING_FORM, type BookingFormData } from "@/src/lib/bookings/useBookingDraft";
import { forgetBookingPassword, heldBookingPassword, holdBookingPassword } from "@/src/lib/bookings/bookingPassword";

const KEY = "dedes_booking_draft";
const box = { id: "box", name: "Box Braids" } as unknown as BraidStyle;
const knotless = { id: "knotless", name: "Knotless" } as unknown as BraidStyle;
const saved = { styleId: "box", currentStep: 3, date: "November 25, 2026", time: "10:00 AM", name: "Ada", email: "a@b.co", phone: "(214) 555-0100", notes: "Fine braids" };
const stored = () => JSON.parse(sessionStorage.getItem(KEY) ?? "{}");

/** A tiny host for the hook, with the same state the booking page owns. */
function useHost(styleParam: string | null, styles: BraidStyle[]) {
    const [selectedStyle, setSelectedStyle] = useState<BraidStyle | null>(null);
    const [currentStep, setCurrentStep] = useState(1);
    const [bookingData, setBookingData] = useState<BookingFormData>(EMPTY_BOOKING_FORM);
    const stylesRef = useRef<BraidStyle[]>(styles);
    const draftStyleId = useRef<string | undefined>(undefined);
    const draft = useBookingDraft({ styleParam, stylesRef, draftStyleId, selectedStyle, currentStep, bookingData, setSelectedStyle, setCurrentStep, setBookingData });
    return { ...draft, selectedStyle, currentStep, bookingData, setBookingData, draftStyleId };
}

beforeEach(() => {
    sessionStorage.clear();
    forgetBookingPassword();
});
afterEach(cleanup);

describe("useBookingDraft", () => {
    it("restores the step and the fields, and flags the draft as restored", () => {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
        const { result } = renderHook(() => useHost(null, [box, knotless]));

        expect(result.current.currentStep).toBe(3);
        expect(result.current.bookingData).toMatchObject({ date: "November 25, 2026", time: "10:00 AM", name: "Ada", notes: "Fine braids" });
        expect(result.current.draftRestored).toBe(true);
    });

    it("selects the saved style when the styles are already loaded", () => {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
        const { result } = renderHook(() => useHost(null, [box, knotless]));
        expect(result.current.selectedStyle?.id).toBe("box");
    });

    it("remembers the saved style id when the styles have not loaded yet, and keeps saving it", () => {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
        const { result } = renderHook(() => useHost(null, []));

        expect(result.current.selectedStyle).toBeNull();
        expect(result.current.draftStyleId.current).toBe("box");
        expect(stored().styleId).toBe("box");
    });

    it("lets ?style= in the URL win over the saved style", () => {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
        const { result } = renderHook(() => useHost("knotless", [box, knotless]));

        expect(result.current.selectedStyle).toBeNull(); // the page picks the URL style when styles arrive
        expect(result.current.draftStyleId.current).toBeUndefined();
    });

    it("does not flag a fresh visit as restored", () => {
        const { result } = renderHook(() => useHost(null, [box]));
        expect(result.current.draftRestored).toBe(false);
        expect(result.current.currentStep).toBe(1);
    });

    it("saves later changes to the draft", () => {
        const { result } = renderHook(() => useHost(null, [box]));
        act(() => result.current.setBookingData((prev) => ({ ...prev, name: "Grace", washingAddon: true })));

        expect(stored()).toMatchObject({ name: "Grace", washingAddon: true, currentStep: 1 });
    });
});

describe("useBookingDraft and the password", () => {
    const type = (result: { current: ReturnType<typeof useHost> }, password: string) =>
        act(() => result.current.setBookingData((prev) => ({ ...prev, password })));
    const host = () => renderHook(() => useHost(null, [box]));

    it("keeps a typed password in memory, never in storage", () => {
        const { result } = host();
        type(result, "secret-pass");

        expect(sessionStorage.getItem(KEY)).not.toContain("secret-pass");
        expect(stored().passwordEntered).toBe(true);
        expect(heldBookingPassword()).toBe("secret-pass");
    });

    it("restores it when the booking page opens again without a reload", () => {
        const first = host();
        type(first.result, "secret-pass");
        first.unmount();

        expect(host().result.current.bookingData.password).toBe("secret-pass");
    });

    it("after a reload, starts empty but still remembers that one was typed", () => {
        const first = host();
        type(first.result, "secret-pass");
        first.unmount();
        forgetBookingPassword(); // what a reload does to memory

        const second = host();
        expect(second.result.current.bookingData.password).toBe("");
        expect(stored().passwordEntered).toBe(true);
    });

    it("forgets it when the guest clears the field", () => {
        const { result } = host();
        type(result, "secret-pass");
        type(result, "");

        expect(heldBookingPassword()).toBe("");
        expect(stored().passwordEntered).toBe(false);
    });
});

describe("useBookingDraft and the password under React's development double-run", () => {
    it("still restores it", () => {
        holdBookingPassword("secret-pass");
        sessionStorage.setItem(KEY, JSON.stringify({ ...saved, passwordEntered: true }));
        const { result } = renderHook(() => useHost(null, [box]), { wrapper: StrictMode });

        expect(result.current.bookingData.password).toBe("secret-pass");
        expect(heldBookingPassword()).toBe("secret-pass");
    });
});
