/**
 * The payment provider to show for a shop order on the owner dashboard.
 *
 * The server records the provider in `payment.provider` ("stripe" or "paypal"). Orders have no
 * top-level `paymentMethod`, and the dashboard used to fall back to "Stripe" when it was missing, which
 * mislabelled every PayPal order. Order of trust: the recorded provider, then the provider's own ids,
 * then any free text in `paymentMethod`. With none of these the answer is "Unknown", never a guess.
 */
type OrderPaymentInfo = {
    paymentMethod?: string;
    payment?: { provider?: string; stripeSessionId?: string; paypalOrderId?: string };
};

const KNOWN: Record<string, string> = { stripe: "Stripe", paypal: "PayPal" };

export function paymentProviderLabel(order: OrderPaymentInfo): string {
    const provider = order.payment?.provider?.trim();
    if (provider) return KNOWN[provider.toLowerCase()] ?? provider;
    if (order.payment?.paypalOrderId) return "PayPal";
    if (order.payment?.stripeSessionId) return "Stripe";
    const text = order.paymentMethod?.trim();
    return text || "Unknown";
}
