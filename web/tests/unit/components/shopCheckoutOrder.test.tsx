// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// Checkout remembers the order it starts, so only that browser empties its cart afterwards.

const mocks = vi.hoisted(() => ({ authFetch: vi.fn() }));

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/lib/shop/cartStore", () => ({
    useCart: () => ({ cart: [{ productId: "p1", name: "Bonnet", priceCents: 1000, quantity: 1, image: "" }], cartTotal: 1000, cartCount: 1 }),
}));
const user = { uid: "u1" };
const profile = { name: "Ada", email: "ada@example.com", phone: "(214) 555-0100" };
vi.mock("@/src/providers/AuthProvider", () => ({ useAuth: () => ({ user, profile }) }));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}) }));
vi.mock("@/src/lib/firebase/auth", () => ({ signUpUser: vi.fn() }));
vi.mock("firebase/firestore", () => ({ doc: vi.fn(), getDoc: vi.fn() }));
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch: mocks.authFetch }));
vi.mock("@/components/ui/AppImage", () => ({ AppImage: () => null }));
vi.mock("@/components/StripeCheckout", () => ({
    default: ({ onBeforeRedirect }: { onBeforeRedirect: () => Promise<void> }) => (
        <button onClick={() => void onBeforeRedirect().catch(() => {})}>Pay with card</button>
    ),
}));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: vi.fn() }),
    Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Input: ({ value }: { value?: string }) => <input readOnly value={value ?? ""} />,
}));

import ShopCheckoutPage from "@/app/shop/checkout/page";
import { takeStartedOrder } from "@/src/lib/shop/startedOrder";
import { computeShopTotals } from "@/src/lib/shop/orderPricing";

afterEach(() => {
    cleanup();
    localStorage.clear();
});

const pay = async (reply: unknown, status: number) => {
    mocks.authFetch.mockReset().mockResolvedValue(new Response(JSON.stringify(reply), { status }));
    render(<ShopCheckoutPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Pay with card" }));
    await vi.waitFor(() => expect(mocks.authFetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    return JSON.parse(mocks.authFetch.mock.calls[0][1].body).orderId as string;
};

describe("shop checkout", () => {
    it("remembers the order once the server has created it", async () => {
        const id = await pay({ success: true, totals: computeShopTotals(1000, 0, "pickup") }, 200);
        expect(takeStartedOrder(id)).toBe(true);
    });

    it("remembers nothing when the order is refused", async () => {
        const id = await pay({ success: false, error: "Out of stock" }, 409);
        expect(takeStartedOrder(id)).toBe(false);
    });
});
