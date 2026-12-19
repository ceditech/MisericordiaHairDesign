import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Doc = Record<string, unknown>;

const state = vi.hoisted(() => ({
    tokens: {} as Record<string, { uid: string; email?: string; email_verified?: boolean }>,
    users: {} as Record<string, { role?: string } | undefined>,
    orders: {} as Record<string, Record<string, unknown>>,
    products: {} as Record<string, Record<string, unknown>>,
    stripe: {
        session: {} as Record<string, unknown>,
        refunds: [] as Array<{ id: string; status: string; amount: number }>,
        created: [] as Array<{ params: Record<string, unknown>; key?: string }>,
        createResult: { id: "re_1", status: "succeeded", amount: 3882 } as { id: string; status: string; amount: number },
        createError: null as Error | null,
    },
    paypal: {
        order: {} as Record<string, unknown>,
        posts: [] as Array<{ url: string; requestId?: string; body?: string }>,
        refundResult: { id: "PPR-1", status: "COMPLETED" } as Record<string, unknown>,
        refundError: null as Error | null,
    },
}));

vi.mock("@/src/lib/firebase/admin", () => {
    const store = (col: string) => (col === "shopOrders" ? state.orders : col === "products" ? state.products : col === "users" ? state.users : {}) as Record<string, Record<string, unknown> | undefined>;
    // Applies a Firestore update (dot paths and increments) to the fake document.
    const apply = (target: Record<string, unknown>, data: Record<string, unknown>) => {
        for (const [path, value] of Object.entries(data)) {
            const keys = path.split(".");
            let node = target;
            for (const key of keys.slice(0, -1)) node = (node[key] ??= {}) as Record<string, unknown>;
            const last = keys[keys.length - 1];
            const inc = (value as { increment?: number } | null)?.increment;
            node[last] = typeof inc === "number" ? (node[last] as number) + inc : value;
        }
    };
    const ref = (col: string, id: string) => ({
        col,
        id,
        get: async () => {
            const data = store(col)[id];
            return { exists: data !== undefined, data: () => (data === undefined ? undefined : structuredClone(data)) };
        },
    });
    return {
        adminDb: {
            collection: (col: string) => ({ doc: (id: string) => ref(col, id) }),
            runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
                fn({
                    get: (r: { get: () => Promise<unknown> }) => r.get(),
                    update: (r: { col: string; id: string }, data: Record<string, unknown>) => apply(store(r.col)[r.id]!, data),
                }),
        },
        adminAuth: {
            verifyIdToken: async (t: string) => {
                const d = state.tokens[t];
                if (!d) throw new Error("bad token");
                return d;
            },
        },
    };
});
vi.mock("firebase-admin/firestore", () => ({
    FieldValue: { serverTimestamp: () => "TS", increment: (n: number) => ({ increment: n }) },
}));
vi.mock("@/src/lib/payments/stripeServer", () => ({
    getStripeServer: () => ({
        checkout: { sessions: { retrieve: async () => state.stripe.session } },
        refunds: {
            list: async () => ({ data: state.stripe.refunds }),
            create: async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
                state.stripe.created.push({ params, key: options?.idempotencyKey });
                if (state.stripe.createError) throw state.stripe.createError;
                state.stripe.refunds.push(state.stripe.createResult);
                return state.stripe.createResult;
            },
        },
    }),
}));
vi.mock("@/src/lib/payments/paypalServer", () => ({
    paypalServer: {
        request: async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
            if (init?.method !== "POST") return state.paypal.order;
            state.paypal.posts.push({ url, requestId: init.headers?.["PayPal-Request-Id"], body: init.body });
            if (state.paypal.refundError) throw state.paypal.refundError;
            return state.paypal.refundResult;
        },
    },
}));

import { POST } from "@/app/api/admin/shop-orders/refund/route";

const stripeOrder = (over: Doc = {}) => ({
    status: "paid",
    items: [{ productId: "edge", quantity: 2 }, { productId: "gel", quantity: 1 }],
    totalCents: 3882,
    payment: { provider: "stripe", status: "paid", sessionId: "cs_1", stripeSessionId: "cs_1" },
    ...over,
});
const paypalOrder = (over: Doc = {}) =>
    stripeOrder({ totalCents: 2165, payment: { provider: "paypal", status: "paid", sessionId: "PP-1", paypalOrderId: "PP-1" }, ...over });
const paypalState = (captureStatus = "COMPLETED", refunds: unknown[] = []) => ({
    purchase_units: [{ payments: { captures: [{ id: "CAP-1", status: captureStatus, amount: { value: "21.65" } }], refunds } }],
});

const refund = (body: Doc = { orderId: "shop_1" }, token: string | null = "owner") => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    return POST(new NextRequest("http://localhost/api/admin/shop-orders/refund", { method: "POST", headers, body: JSON.stringify(body) }), {});
};
const payment = () => state.orders.shop_1.payment as Record<string, unknown>;

beforeEach(() => {
    state.tokens = {
        owner: { uid: "o1" },
        admin: { uid: "a1" },
        assistant: { uid: "s1" },
        client: { uid: "c1" },
        super: { uid: "x1", email: "sales@edxstore.com", email_verified: true },
    };
    state.users = { o1: { role: "owner" }, a1: { role: "admin" }, s1: { role: "assistant" }, c1: { role: "client" } };
    state.orders = { shop_1: stripeOrder() };
    state.products = { edge: { stock: 10 }, gel: {} };
    state.stripe.session = { payment_intent: "pi_1", amount_total: 3882 };
    state.stripe.refunds = [];
    state.stripe.created = [];
    state.stripe.createResult = { id: "re_1", status: "succeeded", amount: 3882 };
    state.stripe.createError = null;
    state.paypal.order = paypalState();
    state.paypal.posts = [];
    state.paypal.refundResult = { id: "PPR-1", status: "COMPLETED" };
    state.paypal.refundError = null;
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("refund route: who may refund, and what", () => {
    it("is for owners and super admins only", async () => {
        expect((await refund({ orderId: "shop_1" }, null)).status).toBe(401);
        for (const token of ["admin", "assistant", "client"]) {
            expect((await refund({ orderId: "shop_1" }, token)).status).toBe(403);
        }
        expect(state.stripe.created).toHaveLength(0);
        expect((await refund({ orderId: "shop_1" }, "super")).status).toBe(200);
    });

    it("rejects a missing or malformed order id (400) and an unknown order (404)", async () => {
        expect((await refund({})).status).toBe(400);
        expect((await refund({ orderId: "a/b" })).status).toBe(400);
        expect((await refund({ orderId: "shop_missing" })).status).toBe(404);
        expect(state.stripe.created).toHaveLength(0);
    });

    it("refunds only a paid order (409 otherwise, nothing sent to the provider)", async () => {
        for (const status of ["pending_payment", "payment_review", "refunded", undefined]) {
            state.orders.shop_1 = stripeOrder({ payment: { provider: "stripe", status, sessionId: "cs_1" } });
            expect((await refund()).status).toBe(409);
        }
        expect(state.stripe.created).toHaveLength(0);
    });
});

describe("refund route: Stripe", () => {
    it("refunds the whole payment with a repeat-safe key and marks the order refunded", async () => {
        const res = await refund({ orderId: "shop_1", amountCents: 1 });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, status: "refunded", restocked: false, restockedUnits: 0 });
        // The amount is never taken from the browser: no amount at all means "the full payment".
        expect(state.stripe.created).toEqual([{ params: { payment_intent: "pi_1" }, key: expect.stringMatching(/^shop-refund-shop_1-/) }]);
        expect(state.orders.shop_1).toMatchObject({ status: "refunded", fulfillmentStatus: "refunded" });
        expect(payment()).toMatchObject({ status: "refunded", refundId: "re_1", refundedCents: 3882, refundedBy: "o1" });
    });

    it("leaves the order untouched when the provider refuses, and says why", async () => {
        state.stripe.createError = new Error("Insufficient funds in Stripe balance");
        const res = await refund({ orderId: "shop_1", restock: true });
        expect(res.status).toBe(502);
        expect((await res.json()).error).toMatch(/insufficient funds/i);
        expect(state.orders.shop_1).toEqual(stripeOrder());
        expect(state.products.edge.stock).toBe(10);
    });

    it("treats a refund the provider reports as failed like a refusal", async () => {
        state.stripe.createResult = { id: "re_1", status: "failed", amount: 3882 };
        expect((await refund()).status).toBe(502);
        expect(state.orders.shop_1).toEqual(stripeOrder());
    });

    it("records a refund already made in the Stripe dashboard without refunding again", async () => {
        state.stripe.refunds = [{ id: "re_dash", status: "succeeded", amount: 3882 }];
        expect((await refund()).status).toBe(200);
        expect(state.stripe.created).toHaveLength(0);
        expect(payment()).toMatchObject({ status: "refunded", refundId: "re_dash" });
    });

    it("refuses a payment that was already partly refunded (409)", async () => {
        state.stripe.refunds = [{ id: "re_part", status: "succeeded", amount: 500 }];
        const res = await refund();
        expect(res.status).toBe(409);
        expect((await res.json()).error).toMatch(/partly refunded/i);
        expect(state.stripe.created).toHaveLength(0);
        expect(state.orders.shop_1).toEqual(stripeOrder());
    });

    it("shows a pending refund as pending, then only checks it (never refunds twice)", async () => {
        state.stripe.createResult = { id: "re_1", status: "pending", amount: 3882 };
        expect(await (await refund({ orderId: "shop_1", restock: true })).json()).toEqual({ success: true, status: "refund_pending", restocked: false, restockedUnits: 0 });
        expect(state.orders.shop_1).toMatchObject({ status: "refund_pending", fulfillmentStatus: "refund_pending" });
        expect(state.products.edge.stock).toBe(10);

        // Later the provider settles it: the restock asked for at the start now happens.
        state.stripe.refunds = [{ id: "re_1", status: "succeeded", amount: 3882 }];
        expect(await (await refund()).json()).toEqual({ success: true, status: "refunded", restocked: true, restockedUnits: 2 });
        expect(state.stripe.created).toHaveLength(1);
        expect(state.products.edge.stock).toBe(12);
    });

    it("puts a pending refund that failed back to paid, without retrying by itself", async () => {
        state.orders.shop_1 = stripeOrder({ status: "completed", fulfillmentStatus: "fulfilled" });
        state.stripe.createResult = { id: "re_1", status: "pending", amount: 3882 };
        await refund();
        state.stripe.refunds = [{ id: "re_1", status: "failed", amount: 3882 }];
        const res = await refund();
        expect(res.status).toBe(409);
        expect((await res.json()).error).toMatch(/failed/i);
        expect(state.stripe.created).toHaveLength(1);
        expect(state.orders.shop_1).toMatchObject({ status: "completed", fulfillmentStatus: "fulfilled" });
        expect(payment().status).toBe("paid");
    });
});

describe("refund route: PayPal", () => {
    beforeEach(() => {
        state.orders.shop_1 = paypalOrder();
    });

    it("refunds the captured payment with a PayPal-Request-Id and marks the order refunded", async () => {
        expect((await refund()).status).toBe(200);
        expect(state.paypal.posts).toEqual([
            { url: "/v2/payments/captures/CAP-1/refund", requestId: expect.stringMatching(/^shop-refund-shop_1-/), body: "{}" },
        ]);
        expect(payment()).toMatchObject({ status: "refunded", refundId: "PPR-1", refundedCents: 2165 });
        expect(state.stripe.created).toHaveLength(0);
    });

    it("records a refund already made in PayPal without refunding again", async () => {
        state.paypal.order = paypalState("REFUNDED", [{ id: "PPR-dash", status: "COMPLETED", amount: { value: "21.65" } }]);
        expect((await refund()).status).toBe(200);
        expect(state.paypal.posts).toHaveLength(0);
        expect(payment()).toMatchObject({ status: "refunded", refundId: "PPR-dash" });
    });

    it("refuses a partly refunded capture, and leaves the order alone when PayPal errors", async () => {
        state.paypal.order = paypalState("PARTIALLY_REFUNDED", [{ id: "p", status: "COMPLETED", amount: { value: "1.00" } }]);
        expect((await refund()).status).toBe(409);
        expect(state.paypal.posts).toHaveLength(0);

        state.paypal.order = paypalState();
        state.paypal.refundError = new Error("The requested action could not be performed");
        expect((await refund()).status).toBe(502);
        expect(state.orders.shop_1).toEqual(paypalOrder());
    });
});

describe("refund route: restocking", () => {
    it("restocks tracked products only when asked, and only once", async () => {
        expect(await (await refund({ orderId: "shop_1", restock: true })).json()).toMatchObject({ restocked: true });
        expect(state.products).toEqual({ edge: { stock: 12 }, gel: {} });
        expect(state.orders.shop_1.stockRestored).toBe(true);
        expect((await refund({ orderId: "shop_1", restock: true })).status).toBe(409);
        expect(state.products.edge.stock).toBe(12);
    });

    it("leaves stock alone by default", async () => {
        await refund();
        expect(state.products.edge.stock).toBe(10);
    });

    it("reports how many units went back, counting only products that keep a stock number", async () => {
        const body = await (await refund({ orderId: "shop_1", restock: true })).json();
        // edge x2 is tracked, gel x1 is not.
        expect(body).toEqual({ success: true, status: "refunded", restocked: true, restockedUnits: 2 });
        expect(state.orders.shop_1).toMatchObject({ stockRestored: true, stockRestoredUnits: 2 });
    });

    it("reports zero units, and records that, when no product in the order keeps a stock number", async () => {
        state.products = { edge: {}, gel: {} };
        const body = await (await refund({ orderId: "shop_1", restock: true })).json();
        expect(body).toEqual({ success: true, status: "refunded", restocked: true, restockedUnits: 0 });
        expect(state.orders.shop_1).toMatchObject({ stockRestored: true, stockRestoredUnits: 0 });
    });

    it("records no unit count when stock was not asked for", async () => {
        await refund();
        expect("stockRestored" in state.orders.shop_1).toBe(false);
        expect("stockRestoredUnits" in state.orders.shop_1).toBe(false);
    });
});
