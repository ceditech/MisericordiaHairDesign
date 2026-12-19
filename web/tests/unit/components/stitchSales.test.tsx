// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const service = vi.hoisted(() => ({ orders: [] as Array<Record<string, unknown>> }));
const authFetch = vi.hoisted(() => vi.fn());

vi.mock("@/src/lib/firebase/ownerService", () => ({
    subscribeToShopOrders: (cb: (o: unknown[]) => void) => {
        cb(service.orders);
        return () => {};
    },
    updateOrderStatus: vi.fn(),
}));
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch }));
vi.mock("@/components/ui/AppImage", () => ({
    // eslint-disable-next-line @next/next/no-img-element
    AppImage: ({ src, alt }: { src: string; alt?: string }) => <img src={src} alt={alt ?? ""} />,
}));

import StitchSales from "@/src/components/owner/stitch/StitchSales";

const items = [{ name: "Braid Sheen Spray", quantity: 2, productId: "braid-sheen", priceCents: 600 }];
const order = (id: string, email: string, over: Record<string, unknown> = {}) => ({
    id,
    customerEmail: email,
    status: "paid",
    fulfillmentStatus: "paid",
    totalCents: 1732,
    items,
    payment: { provider: "paypal", status: "paid" },
    ...over,
});

beforeEach(() => {
    authFetch.mockReset();
    service.orders = [];
});
afterEach(cleanup);

const select = (email: string) => fireEvent.click(screen.getByText(email));

describe("Shop Sales: payment provider", () => {
    it("labels each order with the provider that took the payment", () => {
        service.orders = [
            order("o_pp", "pp@example.com", { payment: { provider: "paypal", status: "paid" } }),
            order("o_st", "st@example.com", { payment: { provider: "stripe", status: "paid" } }),
            order("o_none", "none@example.com", { payment: undefined }),
        ];
        render(<StitchSales />);
        expect(screen.getAllByText("PayPal")).toHaveLength(1);
        expect(screen.getAllByText("Stripe")).toHaveLength(1);
        expect(screen.getAllByText("Unknown")).toHaveLength(1);
    });
});

describe("Shop Sales: stock after a refund", () => {
    it("shows what a saved refund did to stock", () => {
        service.orders = [
            order("o_back", "back@example.com", {
                status: "refunded", fulfillmentStatus: "refunded",
                payment: { provider: "paypal", status: "refunded" }, stockRestored: true, stockRestoredUnits: 2,
            }),
            order("o_left", "left@example.com", {
                status: "refunded", fulfillmentStatus: "refunded", payment: { provider: "stripe", status: "refunded" },
            }),
        ];
        render(<StitchSales />);
        select("back@example.com");
        expect(screen.getByRole("status").textContent).toBe("2 items put back in stock");
        select("left@example.com");
        expect(screen.getByRole("status").textContent).toBe("Stock not changed");
    });

    it("says what happened to stock right after the owner refunds with the box ticked", async () => {
        service.orders = [order("o_new", "new@example.com", { payment: { provider: "stripe", status: "paid" } })];
        authFetch.mockResolvedValue({ ok: true, json: async () => ({ success: true, status: "refunded", restocked: true, restockedUnits: 2 }) });
        render(<StitchSales />);
        select("new@example.com");
        expect(screen.queryByRole("status")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /refund order/i }));
        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(screen.getByRole("button", { name: /send refund/i }));
        await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Refunded. 2 items put back in stock."));
    });

    it("says stock was not changed when the box was left unticked", async () => {
        service.orders = [order("o_new", "new@example.com", { payment: { provider: "paypal", status: "paid" } })];
        authFetch.mockResolvedValue({ ok: true, json: async () => ({ success: true, status: "refunded", restocked: false, restockedUnits: 0 }) });
        render(<StitchSales />);
        select("new@example.com");
        fireEvent.click(screen.getByRole("button", { name: /refund order/i }));
        fireEvent.click(screen.getByRole("button", { name: /send refund/i }));
        await waitFor(() =>
            expect(screen.getByRole("status").textContent).toBe('Refunded. Stock not changed: "Put items back in stock" was not ticked.'),
        );
    });
});
