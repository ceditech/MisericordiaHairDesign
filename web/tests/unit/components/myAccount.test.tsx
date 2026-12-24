// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// A customer can reach their account, see their shop orders, and come back to it after signing in.

const mocks = vi.hoisted(() => ({
    auth: { user: null, role: null, roleLoading: false, loading: false, profile: null, signOut: vi.fn() } as Record<string, unknown>,
    authFetch: vi.fn(),
    push: vi.fn(),
}));

vi.mock("next/link", () => ({
    default: ({ href, children, onClick }: { href: string; children: React.ReactNode; onClick?: () => void }) => <a href={href} onClick={onClick}>{children}</a>,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/src/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/src/providers/AuthProvider", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/src/hooks/useIsMounted", () => ({ useIsMounted: () => true }));
vi.mock("@/components/ThemeProvider", () => ({ useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme: vi.fn() }) }));
vi.mock("@/src/lib/shop/cartStore", () => ({ useCart: () => ({ cartCount: 0 }) }));
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch: mocks.authFetch }));
vi.mock("@/src/lib/firebase/userBookings", () => ({ getUserBookingHistory: async () => ({ upcoming: [], past: [] }) }));
vi.mock("@/src/lib/firebase/auth", () => ({ signInUser: vi.fn(), signInWithGoogle: vi.fn(), signUpUser: vi.fn() }));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", () => ({ doc: vi.fn(), setDoc: vi.fn(), getDoc: vi.fn(), serverTimestamp: vi.fn() }));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock("@/components/ui", () => ({
    Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Input: () => <input />,
    Drawer: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) => (isOpen ? <div data-testid="drawer">{children}</div> : null),
    Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import Header from "@/components/Header";
import { MyOrders } from "@/components/account/MyOrders";
import ClientDashboardPage from "@/app/client/dashboard/page";
import LoginPage from "@/app/login/page";

const signedIn = (role: string | null = "client") => ({ user: { uid: "ada", email: "ada@example.com", emailVerified: true }, role });
const reply = (body: unknown, status = 200) => mocks.authFetch.mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
    Object.assign(mocks.auth, { user: null, role: null, roleLoading: false, loading: false });
    mocks.authFetch.mockReset();
    mocks.push.mockReset();
    window.history.pushState({}, "", "/");
});
afterEach(cleanup);

describe("header", () => {
    const openMenu = () => {
        render(<Header />);
        fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
        return screen.getByTestId("drawer");
    };

    it("offers Login in the phone menu", () => {
        const drawer = openMenu();
        expect(drawer.querySelector('a[href="/login"]')).not.toBeNull();
        expect(drawer.querySelector('a[href="/client/dashboard"]')).toBeNull();
    });

    it("gives a signed-in customer My account and Logout, in the menu too", () => {
        Object.assign(mocks.auth, signedIn());
        const drawer = openMenu();
        expect(drawer.querySelector('a[href="/client/dashboard"]')?.textContent).toBe("My account");
        expect(drawer.textContent).toContain("Logout");
        expect(document.querySelectorAll('a[href="/client/dashboard"]')).toHaveLength(2); // desktop bar and menu
    });

    // jsdom cannot measure width: the extra link needs more room, so the full bar waits for a wider screen.
    it.each([
        ["a signed-in customer", signedIn(), "xl"],
        ["a visitor", {}, "lg"],
        ["staff", signedIn("owner"), "lg"],
    ])("switches between bar and menu at the right width for %s", (_who, auth, size) => {
        Object.assign(mocks.auth, auth);
        render(<Header />);
        const bar = screen.getByRole("link", { name: "Contact" }).parentElement as HTMLElement;
        const menu = screen.getByRole("button", { name: "Open menu" }).parentElement as HTMLElement;
        expect(bar.className.split(" ")).toEqual(expect.arrayContaining(["hidden", `${size}:flex`]));
        expect(menu.className.split(" ")).toContain(`${size}:hidden`);
        expect(`${bar.className} ${menu.className}`).not.toContain(size === "xl" ? "lg:" : "xl:");
    });

    it("keeps staff on their own Dashboard link", () => {
        Object.assign(mocks.auth, signedIn("owner"));
        render(<Header />);
        expect(document.querySelector('a[href="/client/dashboard"]')).toBeNull();
        expect(screen.getByText("Dashboard")).toBeTruthy();
    });
});

describe("MyOrders", () => {
    const one = { id: "shop_aaaaaa", reference: "AAAAAA", placedAt: "2026-12-01T18:00:00.000Z", statusLabel: "Fulfilled", totalCents: 3248, fulfillmentType: "pickup", items: [{ name: "Silk Bonnet", quantity: 2 }] };

    it("lists each order with its date, items, total and status", async () => {
        reply({ success: true, orders: [one] });
        render(<MyOrders />);
        await screen.findByText("Order #AAAAAA");
        const text = document.body.textContent ?? "";
        for (const part of ["December 1, 2026", "2 \u00d7 Silk Bonnet", "$32.48", "Fulfilled"]) expect(text).toContain(part);
        expect(mocks.authFetch).toHaveBeenCalledWith("/api/shop/orders/mine");
    });

    it("says so when there are none", async () => {
        reply({ success: true, orders: [] });
        render(<MyOrders />);
        expect(await screen.findByText("No orders yet.")).toBeTruthy();
    });

    it("does not claim there are none when loading fails", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        reply({ success: false }, 500);
        render(<MyOrders />);
        expect(await screen.findByText("We couldn\u2019t load your orders. Refresh the page to try again.")).toBeTruthy();
        expect(screen.queryByText("No orders yet.")).toBeNull();
    });
});

describe("signing in from the account page", () => {
    it("links to the login page that exists, asking to come back", async () => {
        render(<ClientDashboardPage />);
        const link = await screen.findByText("Sign In");
        expect(link.closest("a")?.getAttribute("href")).toBe("/login?redirect=/client/dashboard");
    });

    it.each([
        ["/login?redirect=/client/dashboard", "client", "/client/dashboard"],
        ["/login?redirect=//evil.example", "client", "/"],
        ["/login", "client", "/"],
        ["/login?redirect=/client/dashboard", "owner", "/owner"],
    ])("from %s a %s goes to %s", async (url, role, target) => {
        window.history.pushState({}, "", url);
        Object.assign(mocks.auth, signedIn(role));
        render(<LoginPage />);
        await vi.waitFor(() => expect(mocks.push).toHaveBeenCalledWith(target));
    });
});
