/**
 * What the owner is told about stock after a refund.
 *
 * The refund route reports whether it put items back in stock, but the screen used to ignore that, so an
 * owner could not tell "stock was restored" from "the box was not ticked". These helpers turn the result
 * (and, later, the saved order) into one plain sentence.
 */
export type RefundResultInfo = {
    status: "refunded" | "refund_pending";
    restocked: boolean;
    /** Units actually added back to products that keep a stock number. Absent from an older server. */
    restockedUnits?: number;
};

type StoredStock = {
    payment?: { status?: string };
    stockRestored?: boolean;
    stockRestoredUnits?: number;
};

const items = (n: number) => `${n} item${n === 1 ? "" : "s"}`;

/**
 * `restockRequested` is the state of the "Put items back in stock" box for this refund, or `undefined`
 * when the owner did not choose (a status check on a pending refund, where the server uses the choice it
 * saved). With no choice known the message claims only what the server reported.
 */
export function refundResultMessage(result: RefundResultInfo, restockRequested: boolean | undefined): string {
    if (result.status === "refund_pending") {
        return restockRequested
            ? "Refund is pending. Stock will be put back when it completes; press Check refund status later."
            : "Refund is pending. Press Check refund status later.";
    }
    const units = result.restockedUnits;
    if (units !== undefined) {
        if (units > 0) return `Refunded. ${items(units)} put back in stock.`;
        if (result.restocked) return "Refunded. Stock not changed: none of these products keep a stock number.";
    } else if (result.restocked) {
        return "Refunded. Stock was put back.";
    }
    if (restockRequested === undefined) return "Refunded.";
    if (restockRequested) return "Refunded. Stock was already put back for this order.";
    return 'Refunded. Stock not changed: "Put items back in stock" was not ticked.';
}

/** A line for the order panel, from what was saved on the order. Null until the order is refunded. */
export function orderStockNote(order: StoredStock): string | null {
    if (order.payment?.status !== "refunded") return null;
    const units = order.stockRestoredUnits;
    if (typeof units === "number") return units > 0 ? `${items(units)} put back in stock` : "Stock not changed (no stock number kept)";
    if (order.stockRestored) return "Restock was requested; the count was not recorded";
    return "Stock not changed";
}
