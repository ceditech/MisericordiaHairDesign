import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
    orders: [] as Array<{ id: string; data: Record<string, unknown> }>,
    queryThrows: false,
}));

vi.mock("@/src/lib/firebase/admin", () => {
    const makeQuery = (filters: Array<[string, unknown]>) => ({
        where: (f: string, _op: string, v: unknown) => makeQuery([...filters, [f, v]]),
        limit: () => makeQuery(filters),
        get: async () => {
            if (state.queryThrows) throw new Error("internal firestore detail");
            const rows = state.orders.filter((o) => filters.every(([f, v]) => o.data[f] === v));
            return { docs: rows.map((o) => ({ id: o.id, data: () => o.data })) };
        },
    });
    return {
        adminDb: { collection: () => makeQuery([]) },
        adminAuth: {
            verifyIdToken: async (t: string) => {
                if (t !== "ada-token") throw new Error("bad token");
                return { uid: "ada" };
            },
        },
    };
});

import { GET } from "@/app/api/shop/orders/mine/route";

const ts = (iso: string) => ({ toDate: () => new Date(iso), toMillis: () => Date.parse(iso) });
const order = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    data: {
        userId: "ada",
        status: "paid",
        createdAt: ts("2026-12-01T10:00:00Z"),
        fulfillmentType: "pickup",
        items: [{ name: "Silk Bonnet", quantity: 2, priceCents: 1500 }],
        totals: { totalCents: 3248 },
        customerEmail: "ada@example.com",
        payment: { paypalOrderId: "PP-SECRET" },
        ...over,
    },
});
const get = (token?: string) =>
    GET(new NextRequest("http://localhost/api/shop/orders/mine", { headers: token ? { authorization: `Bearer ${token}` } : {} }), {});

beforeEach(() => {
    state.orders = [];
    state.queryThrows = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/shop/orders/mine", () => {
    it("401 without a valid sign-in", async () => {
        expect((await get()).status).toBe(401);
        expect((await get("forged")).status).toBe(401);
    });

    it("returns only the caller's orders, newest first, with the fields the page shows", async () => {
        state.orders = [
            order("shop_aaaaaa"),
            order("shop_bbbbbb", { createdAt: ts("2026-12-09T10:00:00Z") }),
            order("shop_cccccc", { userId: "someone-else" }),
            order("shop_dddddd", { userId: null }),
        ];
        const { orders } = await (await get("ada-token")).json();
        expect(orders.map((o: { id: string }) => o.id)).toEqual(["shop_bbbbbb", "shop_aaaaaa"]);
        expect(orders[1]).toEqual({
            id: "shop_aaaaaa",
            reference: "AAAAAA",
            placedAt: "2026-12-01T10:00:00.000Z",
            statusLabel: "Paid",
            totalCents: 3248,
            fulfillmentType: "pickup",
            items: [{ name: "Silk Bonnet", quantity: 2 }],
        });
    });

    it("leaves out orders that were never paid", async () => {
        state.orders = [order("shop_aaaaaa", { status: "pending_payment" })];
        expect((await (await get("ada-token")).json()).orders).toEqual([]);
    });

    it.each([
        [{ status: "paid" }, "Paid"],
        [{ status: "paid", fulfillmentStatus: "ready" }, "Ready"],
        [{ status: "completed", fulfillmentStatus: "fulfilled" }, "Fulfilled"],
        [{ status: "refund_pending", fulfillmentStatus: "refund_pending" }, "Refund pending"],
        [{ status: "refunded", fulfillmentStatus: "refunded" }, "Refunded"],
        [{ status: "payment_review" }, "Under review"],
        [{ status: "cancelled" }, "Cancelled"],
    ])("names the status of %o", async (fields, label) => {
        state.orders = [order("shop_aaaaaa", fields)];
        expect((await (await get("ada-token")).json()).orders[0].statusLabel).toBe(label);
    });

    it("500 without leaking internal error text", async () => {
        state.queryThrows = true;
        const res = await get("ada-token");
        expect(res.status).toBe(500);
        expect(JSON.stringify(await res.json())).not.toContain("internal firestore detail");
    });
});
