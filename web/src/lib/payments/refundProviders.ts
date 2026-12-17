/**
 * Server-only: a captured Stripe or PayPal payment seen the same way, so the refund logic does not
 * care which provider took the money. Only FULL refunds are made (no amount is ever sent).
 */
import { getStripeServer } from "@/src/lib/payments/stripeServer";
import { paypalServer } from "@/src/lib/payments/paypalServer";

export type RefundState = "succeeded" | "pending" | "failed";

export interface ProviderRefund {
    id: string;
    state: RefundState;
    amountCents: number;
}

export interface ProviderPayment {
    capturedCents: number;
    /** Refunds the provider already holds for this payment, including ones made in its own dashboard. */
    refunds: ProviderRefund[];
    /** Refunds the whole payment. The same key makes a repeated request return the same refund. */
    refundInFull(idempotencyKey: string): Promise<ProviderRefund>;
}

export async function loadStripePayment(sessionId: string): Promise<ProviderPayment> {
    const stripe = getStripeServer();
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!paymentIntent) throw new Error("Stripe has no captured payment for this order.");

    const toRefund = (r: { id: string; status?: string | null; amount: number }): ProviderRefund => ({
        id: r.id,
        state: r.status === "succeeded" ? "succeeded" : r.status === "failed" || r.status === "canceled" ? "failed" : "pending",
        amountCents: r.amount,
    });
    const existing = await stripe.refunds.list({ payment_intent: paymentIntent, limit: 100 });

    return {
        capturedCents: session.amount_total ?? 0,
        refunds: existing.data.map(toRefund),
        refundInFull: async (idempotencyKey) =>
            toRefund(await stripe.refunds.create({ payment_intent: paymentIntent }, { idempotencyKey })),
    };
}

interface PayPalMoney {
    value?: string;
}
interface PayPalRefund {
    id: string;
    status?: string;
    amount?: PayPalMoney;
}
interface PayPalOrder {
    purchase_units?: Array<{
        payments?: {
            captures?: Array<{ id: string; status?: string; amount?: PayPalMoney }>;
            refunds?: PayPalRefund[];
        };
    }>;
}

const cents = (money?: PayPalMoney) => Math.round(Number(money?.value ?? 0) * 100);
const payPalState = (status?: string): RefundState =>
    status === "COMPLETED" ? "succeeded" : status === "FAILED" || status === "CANCELLED" ? "failed" : "pending";

export async function loadPayPalPayment(paypalOrderId: string): Promise<ProviderPayment> {
    const order: PayPalOrder = await paypalServer.request(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`);
    const payments = order.purchase_units?.[0]?.payments;
    const capture = payments?.captures?.[0];
    if (!capture) throw new Error("PayPal has no captured payment for this order.");

    const capturedCents = cents(capture.amount);
    let refunds: ProviderRefund[] = (payments?.refunds ?? []).map((r) => ({
        id: r.id,
        state: payPalState(r.status),
        amountCents: cents(r.amount),
    }));
    // The capture can say it was refunded even when the order lists no refund.
    if (!refunds.length && (capture.status === "REFUNDED" || capture.status === "PARTIALLY_REFUNDED")) {
        refunds = [{ id: "unknown", state: "succeeded", amountCents: capture.status === "REFUNDED" ? capturedCents : 1 }];
    }

    return {
        capturedCents,
        refunds,
        refundInFull: async (idempotencyKey) => {
            const refund: PayPalRefund = await paypalServer.request(`/v2/payments/captures/${encodeURIComponent(capture.id)}/refund`, {
                method: "POST",
                headers: { "PayPal-Request-Id": idempotencyKey, Prefer: "return=representation" },
                body: "{}",
            });
            return { id: refund.id, state: payPalState(refund.status), amountCents: capturedCents };
        },
    };
}
