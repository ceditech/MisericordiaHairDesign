// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// A guest may pay without a password; if they ask for an account it is really created, before the order.

const mocks = vi.hoisted(() => ({
    authFetch: vi.fn(),
    signUpUser: vi.fn(),
    setDoc: vi.fn(),
    calls: [] as string[],
}));

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/lib/shop/cartStore", () => ({
    useCart: () => ({ cart: [{ productId: "p1", name: "Bonnet", priceCents: 1000, quantity: 1, image: "" }], cartTotal: 1000, cartCount: 1 }),
}));
const guest = { user: null, profile: null };
vi.mock("@/src/providers/AuthProvider", () => ({ useAuth: () => guest }));
vi.mock("@/src/lib/firebase/auth", () => ({ signUpUser: mocks.signUpUser }));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", () => ({
    doc: (_db: unknown, ...path: string[]) => path.join("/"),
    getDoc: vi.fn(),
    setDoc: mocks.setDoc,
    serverTimestamp: () => "now",
}));
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch: mocks.authFetch }));
vi.mock("@/components/ui/AppImage", () => ({ AppImage: () => null }));
vi.mock("@/components/StripeCheckout", () => ({
    default: ({ onBeforeRedirect, onError }: { onBeforeRedirect: () => Promise<void>; onError?: (m: string) => void }) => (
        <button onClick={() => void onBeforeRedirect().catch((e: Error) => onError?.(e.message))}>Pay with card</button>
    ),
}));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: vi.fn() }),
    Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));

import ShopCheckoutPage from "@/app/shop/checkout/page";
import { computeShopTotals } from "@/src/lib/shop/orderPricing";

beforeEach(() => {
    mocks.calls.length = 0;
    localStorage.clear();
    mocks.signUpUser.mockReset().mockImplementation(async () => {
        mocks.calls.push("account");
        return { user: { uid: "new-uid" } };
    });
    mocks.setDoc.mockReset().mockResolvedValue(undefined);
    mocks.authFetch.mockReset().mockImplementation(async () => {
        mocks.calls.push("order");
        return new Response(JSON.stringify({ success: true, totals: computeShopTotals(1000, 0, "pickup") }), { status: 200 });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(cleanup);

const password = () => screen.getByPlaceholderText("\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022");
const box = () => screen.getByRole("checkbox") as HTMLInputElement;
const payButton = () => screen.queryByRole("button", { name: "Pay with card" });
const fill = () => {
    render(<ShopCheckoutPage />);
    fireEvent.change(screen.getByPlaceholderText("John Doe"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByPlaceholderText("john@example.com"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("(555) 000-0000"), { target: { value: "2145550100" } });
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("shop checkout account", () => {
    it("is off by default, so a guest can pay without a password and no account is made", async () => {
        fill();
        expect(box().checked).toBe(false);
        fireEvent.click(payButton() as HTMLElement);
        await settle();
        expect(mocks.calls).toEqual(["order"]);
    });

    it("needs 6 characters once asked for", () => {
        fill();
        fireEvent.click(box());
        expect(payButton()).toBeNull();
        fireEvent.change(password(), { target: { value: "abc12" } });
        expect(payButton()).toBeNull();
        fireEvent.change(password(), { target: { value: "abc123" } });
        expect(payButton()).not.toBeNull();
    });

    it("creates the account and its profile before the order, so the order belongs to it", async () => {
        fill();
        fireEvent.click(box());
        fireEvent.change(password(), { target: { value: "abc123" } });
        fireEvent.click(payButton() as HTMLElement);
        await settle();
        expect(mocks.signUpUser).toHaveBeenCalledWith("ada@example.com", "abc123");
        expect(mocks.calls).toEqual(["account", "order"]);
        expect(mocks.setDoc).toHaveBeenCalledWith("users/new-uid", expect.objectContaining({ userId: "new-uid", email: "ada@example.com", displayName: "Ada", role: "client" }));
    });

    it.each([
        ["auth/email-already-in-use", "An account with this email already exists."],
        ["auth/network-request-failed", "We couldn\u2019t create your account."],
    ])("stops before the order and says why on %s", async (code, message) => {
        mocks.signUpUser.mockRejectedValue(Object.assign(new Error(code), { code }));
        fill();
        fireEvent.click(box());
        fireEvent.change(password(), { target: { value: "abc123" } });
        fireEvent.click(payButton() as HTMLElement);
        await settle();
        expect(mocks.authFetch).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain(message);
    });

    it("still takes the order when only the profile could not be saved", async () => {
        mocks.setDoc.mockRejectedValue(new Error("denied"));
        fill();
        fireEvent.click(box());
        fireEvent.change(password(), { target: { value: "abc123" } });
        fireEvent.click(payButton() as HTMLElement);
        await settle();
        expect(mocks.calls).toEqual(["account", "order"]);
    });

    it("offers log-in that returns here, and promises no shipment tracking", () => {
        render(<ShopCheckoutPage />);
        expect(document.querySelector('a[href="/login?redirect=/shop/checkout"]')).not.toBeNull();
        expect(document.body.textContent).not.toMatch(/track your shipments/i);
    });

    it("shows a card-payment problem instead of doing nothing", async () => {
        mocks.authFetch.mockResolvedValue(new Response(JSON.stringify({ success: false, error: "Out of stock" }), { status: 409 }));
        fill();
        fireEvent.click(payButton() as HTMLElement);
        await settle();
        expect(document.body.textContent).toContain("Out of stock");
    });
});
