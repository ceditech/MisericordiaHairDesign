// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

// The success pages must only say an email was sent when the server knows it was.

const mocks = vi.hoisted(() => ({
    params: new URLSearchParams(),
    confirmShopOrder: vi.fn(),
    showToast: vi.fn(),
    clearCart: vi.fn(),
}));

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("next/navigation", () => ({ useSearchParams: () => mocks.params }));
vi.mock("@/src/lib/shop/confirmShopOrder", () => ({ confirmShopOrder: mocks.confirmShopOrder }));
vi.mock("@/src/lib/shop/cartStore", () => ({ useCart: () => ({ clearCart: mocks.clearCart }) }));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: mocks.showToast }),
    Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Modal: ({ isOpen, children, title }: { isOpen: boolean; children: React.ReactNode; title: string }) => (isOpen ? <div>{title}{children}</div> : null),
}));

import ShopSuccessPage from "@/app/shop/success/page";
import { rememberStartedOrder } from "@/src/lib/shop/startedOrder";
import BookingSuccessPage from "@/app/booking/success/page";

const order = (receiptSent?: boolean | null) => ({
    id: "shop_123e4567-e89b-42d3-a456-426614174000", status: "paid", provider: "stripe", amountCents: 4748,
    customerName: "Jane", fulfillmentType: "pickup" as const, shipping: null, items: [],
    totals: { subtotalCents: 4748, discountCents: 0, taxCents: 0, shippingCents: 0, totalCents: 4748 },
    receiptSent,
});

beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mocks.showToast.mockReset();
    mocks.confirmShopOrder.mockReset();
    mocks.clearCart.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("shop success page: the receipt sentence", () => {
    const show = async (receiptSent?: boolean | null) => {
        mocks.params = new URLSearchParams("shopOrderId=shop_1&provider=stripe");
        mocks.confirmShopOrder.mockResolvedValue({ state: "paid", order: order(receiptSent) });
        render(<ShopSuccessPage />);
        await screen.findByText("Thank You for Your Order!");
        return document.body.textContent ?? "";
    };

    it("says it was sent only when it was", async () => {
        expect(await show(true)).toContain("A confirmation receipt has been sent to your email.");
    });

    it("says so when the email failed, and what to do", async () => {
        const text = await show(false);
        expect(text).toContain("We couldn\u2019t email your receipt. Please print this page for your records");
        expect(text).not.toContain("has been sent");
    });

    it.each([null, undefined])("promises nothing as done while the result is %s", async (value) => {
        const text = await show(value);
        expect(text).toContain("Your receipt is on its way.");
        expect(text).not.toContain("has been sent");
    });
});

describe("shop success page: someone else opening the link", () => {
    const open = async (extra: Record<string, unknown> = {}) => {
        mocks.params = new URLSearchParams("shopOrderId=shop_1&provider=stripe");
        mocks.confirmShopOrder.mockResolvedValue({ state: "paid", order: { ...order(true), ...extra } });
        const view = render(<ShopSuccessPage />);
        await screen.findByText("Thank You for Your Order!");
        return view;
    };

    it("keeps their cart", async () => {
        await open();
        expect(mocks.clearCart).not.toHaveBeenCalled();
    });

    it("keeps the cart when this browser started a different order", async () => {
        rememberStartedOrder("shop_other");
        await open();
        expect(mocks.clearCart).not.toHaveBeenCalled();
    });

    it("empties the cart once in the browser that placed the order", async () => {
        rememberStartedOrder("shop_1");
        await open();
        expect(mocks.clearCart).toHaveBeenCalledTimes(1);
        cleanup();
        await open(); // a reload, after the buyer may have added new things
        expect(mocks.clearCart).toHaveBeenCalledTimes(1);
    });

    it("has a print button and no share button", async () => {
        await open();
        expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("shows the town a shipped order goes to, not the street", async () => {
        await open({ fulfillmentType: "shipping", shipping: { city: "Manor", state: "TX", zipCode: "78653" } });
        expect(document.body.textContent).toContain("Shipping to the address you entered at checkout (Manor, TX 78653).");
    });
});

describe("booking success page", () => {
    it("claims no email was sent and offers no sample emails", async () => {
        mocks.params = new URLSearchParams("draftId=draft_abc123&provider=stripe");
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
            ok: true, status: 200,
            json: async () => ({
                styleName: "Box Braids", duration: "3-4 hours", price: "$120", date: "December 30, 2026", time: "10:00 AM",
                clientName: "Ada", clientEmail: "ada@example.com", clientPhone: "(214) 555-0100",
                amountPaidLabel: "$36.00", paymentChoice: "deposit", provider: "stripe",
            }),
        }));
        render(<BookingSuccessPage />);
        await screen.findByText("Booking Confirmed!");
        await act(() => new Promise((resolve) => setTimeout(resolve, 1700))); // the old placeholder answered after 1.5s

        expect(mocks.showToast).not.toHaveBeenCalled();
        expect(screen.queryByRole("button", { name: /Email Preview/ })).toBeNull();
        expect(screen.getByRole("button", { name: /Add to Calendar/ })).toBeTruthy();
    });
});
