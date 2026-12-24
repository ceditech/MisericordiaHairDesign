/** A customer's own order, as the "My account" page shows it. */
export interface CustomerOrder {
    id: string;
    reference: string;
    placedAt: string | null;
    statusLabel: string;
    totalCents: number;
    fulfillmentType: "pickup" | "shipping";
    items: Array<{ name: string; quantity: number }>;
}

/** The order's two status fields (payment status and what the salon marked) in words. */
function statusLabel(status: string, fulfillment: string): string {
    const s = (fulfillment || status).toLowerCase();
    if (s === "refund_pending") return "Refund pending";
    if (s === "refunded") return "Refunded";
    if (s === "cancelled") return "Cancelled";
    if (s === "fulfilled" || s === "completed" || s === "delivered") return "Fulfilled";
    if (s === "ready") return "Ready";
    if (s === "paid") return "Paid";
    if (s === "payment_review") return "Under review";
    return "Processing";
}

export function toCustomerOrder(id: string, d: Record<string, unknown>): CustomerOrder {
    const createdAt = d.createdAt as { toDate?: () => Date } | undefined;
    const totals = d.totals as { totalCents?: number } | undefined;
    const items = Array.isArray(d.items) ? (d.items as Array<{ name?: string; quantity?: number }>) : [];
    return {
        id,
        reference: id.slice(-6).toUpperCase(),
        placedAt: createdAt?.toDate?.().toISOString() ?? null,
        statusLabel: statusLabel(String(d.status ?? ""), String(d.fulfillmentStatus ?? "")),
        totalCents: totals?.totalCents ?? (typeof d.totalCents === "number" ? d.totalCents : 0),
        fulfillmentType: d.fulfillmentType === "shipping" ? "shipping" : "pickup",
        items: items.map((i) => ({ name: i.name ?? "", quantity: i.quantity ?? 0 })),
    };
}
