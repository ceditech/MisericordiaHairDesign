/**
 * Server-only: refunds a paid shop order in full and records it.
 *
 * Order of work: check the order, ask the provider what it already holds, refund if nothing has been,
 * and only then write. A refusal or an error from the provider leaves the order exactly as it was.
 *
 * `payment.status` (set by the server when the money arrived) decides what may happen:
 *   paid            refund it, or record a refund already made in the provider's dashboard
 *   refund_pending  only check how the earlier refund ended (never refunds again)
 * Anything else cannot be refunded here.
 */
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpError } from "@/src/lib/http/HttpError";
import { loadPayPalPayment, loadStripePayment, type ProviderPayment, type ProviderRefund } from "@/src/lib/payments/refundProviders";
import { quantitiesByProduct, type OrderItems } from "@/src/lib/shop/finalizeShopOrder";

interface RefundableOrder {
    status?: string;
    fulfillmentStatus?: string;
    items?: OrderItems;
    stockRestored?: boolean;
    stockRestoredUnits?: number;
    payment?: {
        provider?: string;
        status?: string;
        sessionId?: string;
        stripeSessionId?: string;
        paypalOrderId?: string;
        restockRequested?: boolean;
        beforeRefund?: { status?: string; fulfillmentStatus?: string | null };
    };
}

export interface RefundResult {
    status: "refunded" | "refund_pending";
    restocked: boolean;
    /** Units added back to products that keep a stock number (0 when none do, or no restock happened). */
    restockedUnits: number;
}

function loadPayment(order: RefundableOrder): Promise<ProviderPayment> {
    const p = order.payment ?? {};
    const stripeSession = p.stripeSessionId ?? (p.provider === "stripe" ? p.sessionId : undefined);
    const paypalOrder = p.paypalOrderId ?? (p.provider === "paypal" ? p.sessionId : undefined);
    if (p.provider === "paypal" && paypalOrder) return loadPayPalPayment(paypalOrder);
    if (p.provider === "stripe" && stripeSession) return loadStripePayment(stripeSession);
    throw new HttpError(409, "This order has no online payment to refund.");
}

/** Errors from a provider become a 502 that carries its reason; our own HttpErrors pass through. */
async function askProvider<T>(work: () => Promise<T>): Promise<T> {
    try {
        return await work();
    } catch (err) {
        if (err instanceof HttpError) throw err;
        const reason = err instanceof Error ? err.message : "unknown error";
        console.error("[Shop Refund] Provider error:", reason);
        throw new HttpError(502, `The refund did not go through: ${reason}`);
    }
}

export async function refundShopOrder(
    db: Firestore,
    { orderId, restock, by }: { orderId: string; restock: boolean; by: string },
): Promise<RefundResult> {
    const ref = db.collection("shopOrders").doc(orderId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpError(404, "Order not found");
    const order = snap.data() as RefundableOrder;

    const before = order.payment?.status;
    if (before !== "paid" && before !== "refund_pending") {
        throw new HttpError(409, before === "refunded" ? "This order was already refunded." : "Only a paid order can be refunded.");
    }

    const payment = await askProvider(() => loadPayment(order));
    const active = payment.refunds.filter((r) => r.state !== "failed");
    const activeCents = active.reduce((sum, r) => sum + r.amountCents, 0);

    let refund: ProviderRefund;
    if (active.length && activeCents >= payment.capturedCents) {
        refund = active.find((r) => r.state === "pending") ?? active[0];
    } else if (active.length) {
        throw new HttpError(409, "This payment was already partly refunded. Finish it in the Stripe or PayPal dashboard.");
    } else if (before === "refund_pending") {
        await restorePaid(db, orderId);
        throw new HttpError(409, "The pending refund failed and no money was returned. The order is back to paid; you can try again.");
    } else {
        // A new key each minute: a double click returns the same refund, and a retry after a fixed
        // problem is not answered with the provider's stored error. Neither provider allows refunding
        // more than was captured.
        const key = `shop-refund-${orderId}-${Math.floor(Date.now() / 60_000)}`;
        refund = await askProvider(() => payment.refundInFull(key));
        if (refund.state === "failed") throw new HttpError(502, "The refund did not go through: the provider reported it as failed.");
    }

    const result = await record(db, orderId, refund, restock, by);
    console.info(`[Shop Refund] order ${orderId} ${result.status} (refund ${refund.id}) by ${by}`);
    return result;
}

/** Writes the refund on the order and, once, puts the items back in stock. */
function record(db: Firestore, orderId: string, refund: ProviderRefund, restock: boolean, by: string): Promise<RefundResult> {
    const ref = db.collection("shopOrders").doc(orderId);
    return db.runTransaction(async (tx) => {
        const order = (await tx.get(ref)).data() as RefundableOrder;
        // Another request recorded it while we were asking the provider.
        if (order.payment?.status === "refunded") return { status: "refunded", restocked: false, restockedUnits: 0 };

        const status = refund.state === "succeeded" ? "refunded" : "refund_pending";
        const wanted = restock || order.payment?.restockRequested === true;
        const restocked = status === "refunded" && wanted && !order.stockRestored;

        // Firestore transactions need every read before the first write.
        const quantities = restocked ? [...quantitiesByProduct(order.items)] : [];
        const products = await Promise.all(
            quantities.map(async ([productId, quantity]) => {
                const productRef = db.collection("products").doc(productId);
                return { productRef, quantity, snap: await tx.get(productRef) };
            }),
        );

        // Only products that track stock, as when the order was paid.
        const tracked = products.filter(({ snap }) => snap.exists && typeof snap.data()?.stock === "number");
        const restockedUnits = tracked.reduce((sum, { quantity }) => sum + quantity, 0);

        tx.update(ref, {
            status,
            fulfillmentStatus: status,
            "payment.status": status,
            "payment.refundId": refund.id,
            "payment.refundedCents": refund.amountCents,
            "payment.refundedBy": by,
            "payment.updatedAt": FieldValue.serverTimestamp(),
            ...(status === "refund_pending"
                ? { "payment.restockRequested": wanted }
                : {}),
            // Remembered so a refund that later fails can put the order back as it was.
            ...(order.payment?.status === "paid"
                ? { "payment.beforeRefund": { status: order.status ?? "paid", fulfillmentStatus: order.fulfillmentStatus ?? null } }
                : {}),
            ...(restocked ? { stockRestored: true, stockRestoredUnits: restockedUnits } : {}),
            updatedAt: FieldValue.serverTimestamp(),
        });
        for (const { productRef, quantity } of tracked) {
            tx.update(productRef, { stock: FieldValue.increment(quantity) });
        }
        return { status, restocked, restockedUnits };
    });
}

/** A pending refund failed: the money was not returned, so the order is a paid order again. */
async function restorePaid(db: Firestore, orderId: string): Promise<void> {
    const ref = db.collection("shopOrders").doc(orderId);
    await db.runTransaction(async (tx) => {
        const order = (await tx.get(ref)).data() as RefundableOrder;
        if (order.payment?.status !== "refund_pending") return;
        const before = order.payment.beforeRefund;
        tx.update(ref, {
            status: before?.status ?? "paid",
            fulfillmentStatus: before?.fulfillmentStatus ?? null,
            "payment.status": "paid",
            "payment.updatedAt": FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        });
    });
}
