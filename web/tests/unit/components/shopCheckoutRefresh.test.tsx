// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// Checkout is opened or refreshed directly: the saved cart is still loading on the first render.
// The real cart store is used here so that moment happens as it does in the browser.

const mocks = vi.hoisted(() => ({ push: vi.fn(), authFetch: vi.fn() }));

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }), useSearchParams: () => new URLSearchParams(window.location.search) }));
const guest = { user: null, profile: null };
vi.mock("@/src/providers/AuthProvider", () => ({ useAuth: () => guest }));
vi.mock("@/src/lib/firebase/auth", () => ({ signUpUser: vi.fn() }));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), serverTimestamp: vi.fn() }));
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch: mocks.authFetch }));
vi.mock("@/components/ui/AppImage", () => ({ AppImage: () => null }));
vi.mock("@/components/StripeCheckout", () => ({
    default: ({ shopOrderId, onBeforeRedirect }: { shopOrderId?: string; onBeforeRedirect: () => Promise<void> }) => (
        <button data-order={shopOrderId} onClick={() => void onBeforeRedirect().catch(() => {})}>Pay with card</button>
    ),
}));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: vi.fn() }),
    Button: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => <button onClick={onClick} disabled={disabled}>{children}</button>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));

import ShopCheckoutPage from "@/app/shop/checkout/page";
import { CartProvider } from "@/src/lib/shop/cartStore";
import { computeShopTotals } from "@/src/lib/shop/orderPricing";

const KEY = "misericordia_hair_designs_shop_cart";
const saved = [{ productId: "p1", name: "Bonnet", priceCents: 1000, quantity: 1, image: "" }];
const CANCELLED = "Payment was cancelled. Your cart is still here.";

const open = (url = "/shop/checkout") => {
    window.history.pushState({}, "", url);
    render(<CartProvider><ShopCheckoutPage /></CartProvider>);
};
const fillContact = () => {
    fireEvent.change(screen.getByPlaceholderText("john@example.com"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("(555) 000-0000"), { target: { value: "2145550100" } });
};

beforeEach(() => {
    localStorage.clear();
    mocks.push.mockReset();
    mocks.authFetch.mockReset().mockImplementation(async () => new Response(JSON.stringify({ success: true, totals: computeShopTotals(1000, 0, "pickup") }), { status: 200 }));
});
afterEach(cleanup);

describe("shop checkout opened directly", () => {
    it("stays on checkout when the saved cart has items", () => {
        localStorage.setItem(KEY, JSON.stringify(saved));
        open();
        expect(mocks.push).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain("Bonnet");
        expect(JSON.parse(localStorage.getItem(KEY) as string)).toHaveLength(1);
    });

    it("gives card payment an order number, and creates that order", async () => {
        localStorage.setItem(KEY, JSON.stringify(saved));
        open();
        fillContact();
        const pay = screen.getByRole("button", { name: "Pay with card" });
        expect(pay.getAttribute("data-order")).toMatch(/^shop_/);
        fireEvent.click(pay);
        await vi.waitFor(() => expect(mocks.authFetch).toHaveBeenCalled());
        expect(JSON.parse(mocks.authFetch.mock.calls[0][1].body).orderId).toBe(pay.getAttribute("data-order"));
    });

    it("leaves the PayPal button usable", () => {
        localStorage.setItem(KEY, JSON.stringify(saved));
        open();
        fillContact();
        fireEvent.click(screen.getByText("Pay with your PayPal balance or linked accounts.").closest("button") as HTMLElement);
        expect((screen.getByRole("button", { name: "Pay with" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("still sends an empty cart to the cart page", () => {
        open();
        expect(mocks.push).toHaveBeenCalledWith("/cart");
    });

    it("says so after a cancelled payment, and only then", () => {
        localStorage.setItem(KEY, JSON.stringify(saved));
        open("/shop/checkout?cancelled=true");
        expect(screen.getByRole("status").textContent).toContain(CANCELLED);
        cleanup();
        open();
        expect(screen.queryByText(CANCELLED)).toBeNull();
    });
});
