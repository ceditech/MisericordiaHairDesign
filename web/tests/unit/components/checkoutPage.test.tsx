// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

// Characterization test for the checkout page (app/checkout/page.tsx), written before its helpers were extracted
// (Phase 9.5b) and run unchanged afterwards. It pins what the page writes to Firestore before payment, what it sends
// to the PayPal route, how it creates an account, and how promo codes are applied.
// Firebase, auth, Stripe's button and fetch are mocked; pricing and the draft module are real.

const mocks = vi.hoisted(() => ({
    setDoc: vi.fn(),
    getDoc: vi.fn(),
    uploadString: vi.fn(),
    getDownloadURL: vi.fn(),
    signUpUser: vi.fn(),
    showToast: vi.fn(),
    fetch: vi.fn(),
    auth: { user: null } as { user: unknown; loading?: boolean },
}));

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/components/ui", () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock("@/src/providers/AuthProvider", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/src/lib/firebase/auth", () => ({ signUpUser: mocks.signUpUser }));
vi.mock("@/src/lib/firebase", () => ({ getDb: () => ({ __db: true }) }));
vi.mock("@/src/lib/firebase/client", () => ({ getStorageInstance: () => ({ __storage: true }) }));
vi.mock("firebase/firestore", () => ({
    doc: (_db: unknown, ...path: string[]) => ({ path: path.join("/") }),
    setDoc: mocks.setDoc,
    getDoc: mocks.getDoc,
    serverTimestamp: () => "SERVER_TS",
}));
vi.mock("firebase/storage", () => ({
    ref: (_s: unknown, path: string) => ({ path }),
    uploadString: mocks.uploadString,
    getDownloadURL: mocks.getDownloadURL,
}));
vi.mock("@/src/lib/firebase/ownerService", () => ({
    subscribeToStyles: (cb: (d: unknown[]) => void) => {
        cb([{ id: "box", name: "Box Braids", price: "$120", duration: "3-4 hours", image: "/b.jpg" }]);
        return () => {};
    },
    subscribeToPresets: (cb: (d: unknown[]) => void) => {
        cb([
            { id: "size-small", type: "size", label: "Small", description: "Dense", priceGuidance: "+$40", priceAdjustment: 40 },
            { id: "length-mid", type: "length", label: "Mid-back", inches: "~20 inches", priceAdjustment: 0 },
        ]);
        return () => {};
    },
    subscribeToAddons: (cb: (d: unknown[]) => void) => {
        cb([]);
        return () => {};
    },
}));
// Stripe's hosted-checkout button: here it runs the page's before-redirect hook and reports its error, as the real one does.
vi.mock("@/components/StripeCheckout", () => ({
    default: ({ onBeforeRedirect, onError }: { onBeforeRedirect?: () => Promise<void>; onError?: (message: string) => void }) => (
        <button id="stripe-pay" onClick={() => onBeforeRedirect?.().catch((e: Error) => onError?.(e.message))}>stripe-pay</button>
    ),
}));

import CheckoutPage from "@/app/checkout/page";
import { forgetBookingPassword, heldBookingPassword, holdBookingPassword } from "@/src/lib/bookings/bookingPassword";

const DRAFT_ID = "draft_fixed";
const PHOTO = "data:image/png;base64,AAAA";
const draft = {
    styleId: "box", sizeId: "size-small", lengthId: "length-mid", washingAddon: true, takeDownAddon: false,
    currentStep: 4, date: "November 25, 2026", time: "10:00 AM",
    name: "Ada Lovelace", email: "ada@example.com", phone: "(214) 555-0100", notes: "Fine braids",
    photoPreview: PHOTO, passwordEntered: true, createAccount: true,
};

const seed = (over: Record<string, unknown> = {}) => {
    sessionStorage.setItem("dedes_booking_draft", JSON.stringify({ ...draft, ...over }));
    sessionStorage.setItem("checkoutDraftId", DRAFT_ID);
};
const writes = () => mocks.setDoc.mock.calls.map(([ref, data]) => ({ path: (ref as { path: string }).path, data: data as Record<string, unknown> }));
const draftWrite = () => writes().find((w) => w.path === `bookingDrafts/${DRAFT_ID}`);
const payPal = async () => {
    fireEvent.click(await screen.findByRole("button", { name: /PayPal/ }));
    fireEvent.click(document.getElementById("paypal-pay-button") as HTMLElement);
};

beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    holdBookingPassword("s3cret-pass"); // typed on the booking page, held in memory
    mocks.auth = { user: null };
    mocks.setDoc.mockReset().mockResolvedValue(undefined);
    mocks.getDoc.mockReset();
    mocks.uploadString.mockReset().mockResolvedValue(undefined);
    mocks.getDownloadURL.mockReset().mockResolvedValue("https://storage.test/photo.png");
    mocks.signUpUser.mockReset().mockResolvedValue({ user: { uid: "new-uid" } });
    mocks.showToast.mockReset();
    mocks.fetch.mockReset().mockResolvedValue({ ok: true, status: 200, json: async () => ({ approvalLink: "https://paypal.test/approve" }) });
    vi.stubGlobal("fetch", mocks.fetch);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("checkout page", () => {
    it("shows the empty state when there is no usable draft", async () => {
        render(<CheckoutPage />);
        expect(await screen.findByText("No Booking Found")).toBeTruthy();
    });

    it("writes the booking draft the server reads, then calls the PayPal route", async () => {
        seed({ createAccount: false });
        render(<CheckoutPage />);
        await payPal();

        await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
        const written = draftWrite()!.data;

        // Fields from the draft that are safe to store...
        expect(written).toMatchObject({
            id: DRAFT_ID, styleId: "box", styleName: "Box Braids", sizeName: "Small", lengthName: "Mid-back",
            date: "November 25, 2026", time: "10:00 AM", notes: "Fine braids", washingAddon: true, takeDownAddon: false,
            clientName: "Ada Lovelace", clientEmail: "ada@example.com", clientPhone: "(214) 555-0100",
            paymentChoice: "deposit", promoCode: null, provider: "paypal", userId: null, updatedAt: "SERVER_TS",
        });
        // ...and the ones that must never reach Firestore.
        expect(written).not.toHaveProperty("password");
        expect(written).not.toHaveProperty("createAccount");
        expect(written).not.toHaveProperty("photoPreview");

        const pricing = written.pricing as Record<string, number>;
        expect(Object.keys(pricing).sort()).toEqual(["amountDueCents", "baseCents", "depositCents", "discountCents", "subtotalCents", "taxCents", "totalCents"]);
        expect(pricing.amountDueCents).toBe(pricing.depositCents); // deposit is the default choice
        expect(pricing.depositCents).toBeGreaterThan(0);
        expect(written.amountPaidLabel).toMatch(/^\$\d+\.\d{2}$/);

        const [url, init] = mocks.fetch.mock.calls[0];
        expect(url).toBe("/api/payments/paypal/create-order");
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body)).toEqual({
            sessionType: "booking",
            draftId: DRAFT_ID,
            choice: "deposit",
            returnUrl: `${window.location.origin}/booking/success?provider=paypal&draftId=${DRAFT_ID}`,
            cancelUrl: `${window.location.origin}/checkout?cancelled=true`,
        });
    });

    it("saves the confirmed booking for the success page", async () => {
        seed({ createAccount: false });
        render(<CheckoutPage />);
        await payPal();
        await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

        const confirmed = JSON.parse(localStorage.getItem("dedes_confirmed_booking") ?? "{}");
        expect(confirmed).toMatchObject({
            styleName: "Box Braids", sizeName: "Small", lengthName: "Mid-back", washingAddon: true, takeDownAddon: false,
            duration: "3-4 hours", price: "$120", date: "November 25, 2026", time: "10:00 AM",
            clientName: "Ada Lovelace", clientEmail: "ada@example.com", clientPhone: "(214) 555-0100",
            paymentChoice: "deposit", provider: "paypal", draftId: DRAFT_ID,
        });
        expect(confirmed.amountPaidLabel).toBe((draftWrite()!.data as { amountPaidLabel: string }).amountPaidLabel);
    });

    it("pays the full amount when the visitor chooses to", async () => {
        seed({ createAccount: false });
        render(<CheckoutPage />);
        await screen.findByRole("button", { name: /PayPal/ });
        fireEvent.click(document.getElementById("choice-full") as HTMLElement);
        await payPal();

        await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
        const pricing = draftWrite()!.data.pricing as Record<string, number>;
        expect(pricing.amountDueCents).toBe(pricing.totalCents);
        expect(JSON.parse(mocks.fetch.mock.calls[0][1].body).choice).toBe("full");
        expect(draftWrite()!.data.paymentChoice).toBe("full");
    });

    it("writes the same kind of draft before the Stripe redirect, without calling the PayPal route", async () => {
        seed({ createAccount: false });
        render(<CheckoutPage />);
        fireEvent.click(await screen.findByRole("button", { name: "stripe-pay" }));

        await waitFor(() => expect(draftWrite()).toBeTruthy());
        expect(draftWrite()!.data).toMatchObject({ provider: "stripe", clientEmail: "ada@example.com" });
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    describe("PayPal errors", () => {
        const failWith = async (response: unknown) => {
            mocks.fetch.mockResolvedValue(response);
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await payPal();
        };

        it("explains a 401 as a configuration problem", async () => {
            await failWith({ ok: false, status: 401, json: async () => ({}) });
            expect(await screen.findByText(/PayPal configuration error/)).toBeTruthy();
        });

        it("shows the server's message", async () => {
            await failWith({ ok: false, status: 500, json: async () => ({ error: "Order exploded" }) });
            expect(await screen.findByText("Order exploded")).toBeTruthy();
        });

        it("falls back to the status code when the body is not JSON", async () => {
            await failWith({ ok: false, status: 502, json: async () => { throw new Error("not json"); } });
            expect(await screen.findByText("Server error (502)")).toBeTruthy();
        });

        it("fails when the server returns no approval link", async () => {
            await failWith({ ok: true, status: 200, json: async () => ({}) });
            expect(await screen.findByText("No PayPal approval link returned by server.")).toBeTruthy();
        });
    });

    describe("account creation", () => {
        it("creates the account and profile for a guest who asked for one, and links the draft to it", async () => {
            seed();
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(mocks.signUpUser).toHaveBeenCalledWith("ada@example.com", "s3cret-pass");
            const profile = writes().find((w) => w.path === "users/new-uid")!;
            expect(profile.data).toMatchObject({ userId: "new-uid", email: "ada@example.com", displayName: "Ada Lovelace", phone: "(214) 555-0100", role: "client" });
            expect(draftWrite()!.data.userId).toBe("new-uid");
        });

        it("does not create an account for a signed-in visitor, and links the draft to them", async () => {
            mocks.auth = { user: { uid: "existing-uid" } };
            seed();
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(mocks.signUpUser).not.toHaveBeenCalled();
            expect(draftWrite()!.data.userId).toBe("existing-uid");
        });

        it("does not create an account when the visitor did not ask for one", async () => {
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(mocks.signUpUser).not.toHaveBeenCalled();
        });

        const taken = /This email already has an account/;
        const guestButton = () => screen.findByRole("button", { name: "Continue as a guest" });

        it.each(["PayPal", "card"])("stops a %s payment when the email already has an account, and offers both ways on", async (method) => {
            mocks.signUpUser.mockRejectedValue({ code: "auth/email-already-in-use" });
            seed();
            render(<CheckoutPage />);
            if (method === "PayPal") await payPal();
            else fireEvent.click(await screen.findByRole("button", { name: "stripe-pay" }));

            expect(await screen.findByText(taken)).toBeTruthy();
            expect(screen.getAllByText(taken)).toHaveLength(1);
            expect(screen.queryByRole("button", { name: "Dismiss error" })).toBeNull();
            expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login?redirect=/checkout");
            expect(await guestButton()).toBeTruthy();
            expect(draftWrite()).toBeUndefined();
            expect(mocks.fetch).not.toHaveBeenCalled();
        });

        it("stops with the same choices when account creation fails for another reason", async () => {
            mocks.signUpUser.mockRejectedValue({ code: "auth/network-request-failed" });
            seed();
            render(<CheckoutPage />);
            await payPal();

            expect(await screen.findByText(/We couldn't create your account/)).toBeTruthy();
            expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
            expect(await guestButton()).toBeTruthy();
            expect(draftWrite()).toBeUndefined();
            expect(mocks.fetch).not.toHaveBeenCalled();
        });

        it("books as a guest after that choice, without trying the account again", async () => {
            mocks.signUpUser.mockRejectedValue({ code: "auth/email-already-in-use" });
            seed();
            render(<CheckoutPage />);
            await payPal();
            fireEvent.click(await guestButton());

            expect(screen.queryByText(taken)).toBeNull();
            expect(heldBookingPassword()).toBe("");
            expect(JSON.parse(sessionStorage.getItem("dedes_booking_draft")!)).toMatchObject({ createAccount: false, passwordEntered: false });
            expect(mocks.fetch).not.toHaveBeenCalled(); // the visitor presses Pay again

            fireEvent.click(document.getElementById("paypal-pay-button") as HTMLElement);
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(mocks.signUpUser).toHaveBeenCalledTimes(1);
            expect(draftWrite()!.data.userId).toBeNull();
        });

        it("stops asking for a lost password once the visitor chooses to be a guest", async () => {
            mocks.signUpUser.mockRejectedValue({ code: "auth/email-already-in-use" });
            forgetBookingPassword();
            seed();
            render(<CheckoutPage />);
            fireEvent.change(await screen.findByLabelText("Re-enter your password"), { target: { value: "new-secret" } });
            await payPal();
            fireEvent.click(await guestButton());

            expect(screen.queryByLabelText("Re-enter your password")).toBeNull();
            expect(heldBookingPassword()).toBe("");
        });

        it("stops with a message when the email is invalid", async () => {
            mocks.signUpUser.mockRejectedValue({ code: "auth/invalid-email" });
            seed();
            render(<CheckoutPage />);
            await payPal();

            expect(await screen.findByText("The email provided is invalid. Please double-check it.")).toBeTruthy();
            expect(draftWrite()).toBeUndefined();
            expect(mocks.fetch).not.toHaveBeenCalled();
        });
    });

    describe("password lost to a reload", () => {
        const box = () => screen.findByLabelText("Re-enter your password");
        const reload = (over: Record<string, unknown> = {}) => {
            forgetBookingPassword();
            seed(over);
            render(<CheckoutPage />);
        };

        it("asks again, and creates the account with what is typed", async () => {
            reload();
            fireEvent.change(await box(), { target: { value: "new-secret" } });
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(mocks.signUpUser).toHaveBeenCalledWith("ada@example.com", "new-secret");
            expect(draftWrite()!.data.userId).toBe("new-uid");
        });

        it("books as a guest when the box is left blank", async () => {
            reload();
            await box();
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(mocks.signUpUser).not.toHaveBeenCalled();
            expect(draftWrite()!.data.userId).toBeNull();
        });

        it.each(["PayPal", "card"])("stops a password under 6 characters before a %s payment", async (method) => {
            reload();
            fireEvent.change(await box(), { target: { value: "abc" } });
            if (method === "PayPal") await payPal();
            else fireEvent.click(screen.getByRole("button", { name: "stripe-pay" }));

            expect(await screen.findByText(/needs at least 6 characters, or leave it blank/)).toBeTruthy();
            expect(mocks.signUpUser).not.toHaveBeenCalled();
            expect(draftWrite()).toBeUndefined();
            expect(mocks.fetch).not.toHaveBeenCalled();
        });

        it.each([
            ["the password is still in memory", { memory: true, over: {}, user: null }],
            ["no password was typed", { memory: false, over: { passwordEntered: false }, user: null }],
            ["no account was asked for", { memory: false, over: { createAccount: false }, user: null }],
            ["the visitor is signed in", { memory: false, over: {}, user: { uid: "existing-uid" } }],
            ["sign-in is still being checked", { memory: false, over: {}, user: null, loading: true }],
        ])("does not ask when %s", async (_label, { memory, over, user, loading }: { memory: boolean; over: Record<string, unknown>; user: unknown; loading?: boolean }) => {
            if (!memory) forgetBookingPassword();
            mocks.auth = { user, loading };
            seed(over);
            render(<CheckoutPage />);
            await screen.findByRole("button", { name: "stripe-pay" });
            expect(screen.queryByLabelText("Re-enter your password")).toBeNull();
        });

        it("forgets the password once the account exists, having never stored it", async () => {
            seed();
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(heldBookingPassword()).toBe("");
            const stored = JSON.stringify([{ ...sessionStorage }, { ...localStorage }]);
            expect(stored).not.toContain("s3cret-pass");
        });
    });

    describe("inspiration photo", () => {
        it("uploads the photo with its own type and stores the download link", async () => {
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());

            expect(mocks.uploadString).toHaveBeenCalledTimes(1);
            const [ref, data, format, metadata] = mocks.uploadString.mock.calls[0];
            expect(ref.path).toMatch(new RegExp(`^bookingDrafts/${DRAFT_ID}/inspiration_\\d+\\.png$`));
            expect(data).toBe(PHOTO);
            expect(format).toBe("data_url");
            expect(metadata).toEqual({ contentType: "image/png" });
            expect(draftWrite()!.data.photoUrl).toBe("https://storage.test/photo.png");
        });

        it("keeps booking when the upload fails, with no photo link", async () => {
            mocks.uploadString.mockRejectedValue(new Error("storage down"));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(draftWrite()!.data.photoUrl).toBeNull();
        });

        it("reuses a photo that is already a link, without uploading", async () => {
            seed({ createAccount: false, photoPreview: "https://cdn.test/p.jpg" });
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(mocks.uploadString).not.toHaveBeenCalled();
            expect(draftWrite()!.data.photoUrl).toBe("https://cdn.test/p.jpg");
        });

        it("stores no photo link when there is no photo", async () => {
            seed({ createAccount: false, photoPreview: "" });
            render(<CheckoutPage />);
            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            expect(mocks.uploadString).not.toHaveBeenCalled();
            expect(draftWrite()!.data.photoUrl).toBeNull();
        });
    });

    describe("layout and controls", () => {
        const pressed = (id: string) => document.getElementById(id)?.getAttribute("aria-pressed");

        it("starts on the deposit option and card payment, and switches both", async () => {
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await screen.findByRole("button", { name: "stripe-pay" });
            expect(pressed("choice-deposit")).toBe("true");
            expect(pressed("choice-full")).toBe("false");
            expect(pressed("payment-method-stripe")).toBe("true");
            expect(document.getElementById("paypal-pay-button")).toBeNull();

            fireEvent.click(document.getElementById("choice-full") as HTMLElement);
            expect(pressed("choice-full")).toBe("true");
            expect(pressed("choice-deposit")).toBe("false");

            fireEvent.click(document.getElementById("payment-method-paypal") as HTMLElement);
            expect(pressed("payment-method-paypal")).toBe("true");
            expect(document.getElementById("paypal-pay-button")).toBeTruthy();
            expect(screen.queryByRole("button", { name: "stripe-pay" })).toBeNull();
        });

        it("shows the balance and the deposit note only while paying a deposit", async () => {
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await screen.findByText("Balance at appointment");
            expect(screen.getByText(/Non-refundable · Applied to total at appointment/)).toBeTruthy();

            fireEvent.click(document.getElementById("choice-full") as HTMLElement);
            expect(screen.queryByText("Balance at appointment")).toBeNull();
            expect(screen.queryByText(/Non-refundable · Applied to total at appointment/)).toBeNull();
        });

        it("labels the PayPal button with the amount due and shows progress while the order is created", async () => {
            mocks.fetch.mockReturnValue(new Promise(() => {}));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            fireEvent.click(await screen.findByRole("button", { name: /PayPal/ }));
            expect(screen.getByText(/^Pay \$\d+\.\d{2} with PayPal$/)).toBeTruthy();

            fireEvent.click(document.getElementById("paypal-pay-button") as HTMLElement);
            expect(await screen.findByText("Redirecting to PayPal…")).toBeTruthy();
            expect((document.getElementById("paypal-pay-button") as HTMLButtonElement).disabled).toBe(true);
        });

        it("dismisses the error banner", async () => {
            mocks.fetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: "Order exploded" }) });
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await payPal();
            await screen.findByText("Order exploded");

            fireEvent.click(screen.getByRole("button", { name: "Dismiss error" }));
            expect(screen.queryByText("Order exploded")).toBeNull();
        });

        it("shows the booking details, the policies, and the inspiration photo only when there is one", async () => {
            seed({ createAccount: false });
            const view = render(<CheckoutPage />);
            expect(await screen.findByText("November 25, 2026")).toBeTruthy();
            expect(screen.getByText("Ada Lovelace")).toBeTruthy();
            expect(screen.getByText("ada@example.com")).toBeTruthy();
            expect(screen.getByText("Cancellation Policy")).toBeTruthy();
            expect(screen.getByText("Price Note Policy")).toBeTruthy();
            expect(screen.getByAltText("Inspiration")).toBeTruthy();
            view.unmount();

            seed({ createAccount: false, photoPreview: "" });
            render(<CheckoutPage />);
            await screen.findByText("Ada Lovelace");
            expect(screen.queryByAltText("Inspiration")).toBeNull();
        });

        it("shows a discount line once a code is applied", async () => {
            mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ active: true, discountPercent: 20 }) });
            seed({ createAccount: false });
            render(<CheckoutPage />);
            expect(await screen.findByText("Estimated total")).toBeTruthy();
            expect(screen.queryByText("Discount")).toBeNull();

            fireEvent.change(screen.getByPlaceholderText("Promo Code"), { target: { value: "summer" } });
            expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(false);
            fireEvent.click(screen.getByRole("button", { name: "Apply" }));
            expect(await screen.findByText("Discount")).toBeTruthy();
        });

        it("keeps Apply disabled while the code field is empty", async () => {
            seed({ createAccount: false });
            render(<CheckoutPage />);
            expect((await screen.findByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
        });
    });

    describe("promo codes", () => {
        const apply = async (code: string) => {
            fireEvent.change(await screen.findByPlaceholderText("Promo Code"), { target: { value: code } });
            fireEvent.click(screen.getByRole("button", { name: "Apply" }));
        };
        const snap = (data: Record<string, unknown> | null) => ({ exists: () => data !== null, data: () => data });

        it("looks the code up upper-cased, applies its discount and records it on the draft", async () => {
            mocks.getDoc.mockResolvedValue(snap({ active: true, discountPercent: 20 }));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await apply("  summer ");

            await waitFor(() => expect(mocks.showToast).toHaveBeenCalledWith("SUMMER applied! 20% discount added.", "success"));
            expect((mocks.getDoc.mock.calls[0][0] as { path: string }).path).toBe("codes/SUMMER");
            expect(screen.getByText("Code Applied")).toBeTruthy();

            await payPal();
            await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
            const written = draftWrite()!.data;
            expect(written.promoCode).toBe("SUMMER");
            expect((written.pricing as Record<string, number>).discountCents).toBeGreaterThan(0);
        });

        it("uses 10% when the stored percent is missing or out of range", async () => {
            for (const bad of [undefined, 0, -5, 150, "20"]) {
                cleanup();
                mocks.showToast.mockReset();
                mocks.getDoc.mockResolvedValue(snap({ active: true, discountPercent: bad }));
                seed({ createAccount: false });
                render(<CheckoutPage />);
                await apply("code");
                await waitFor(() => expect(mocks.showToast).toHaveBeenCalledWith("CODE applied! 10% discount added.", "success"));
            }
        });

        it("accepts exactly 100%", async () => {
            mocks.getDoc.mockResolvedValue(snap({ active: true, discountPercent: 100 }));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await apply("free");
            await waitFor(() => expect(mocks.showToast).toHaveBeenCalledWith("FREE applied! 100% discount added.", "success"));
        });

        it.each([
            ["a code that does not exist", null],
            ["a code that is not active", { active: false, discountPercent: 20 }],
            ["a code whose active flag is not exactly true", { active: "true", discountPercent: 20 }],
        ])("rejects %s", async (_label, data) => {
            mocks.getDoc.mockResolvedValue(snap(data));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await apply("nope");

            expect(await screen.findByText("Invalid or expired promotional code.")).toBeTruthy();
            expect(screen.queryByText("Code Applied")).toBeNull();
        });

        it("asks the visitor to try again when the lookup fails", async () => {
            mocks.getDoc.mockRejectedValue(new Error("offline"));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await apply("nope");
            expect(await screen.findByText("Error validating code. Please try again.")).toBeTruthy();
        });

        it("removes an applied code", async () => {
            mocks.getDoc.mockResolvedValue(snap({ active: true, discountPercent: 20 }));
            seed({ createAccount: false });
            render(<CheckoutPage />);
            await apply("summer");
            await screen.findByText("Code Applied");
            fireEvent.click(screen.getByRole("button", { name: "Remove" }));
            expect(await screen.findByPlaceholderText("Promo Code")).toBeTruthy();
        });
    });
});
