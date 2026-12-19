import { describe, expect, it } from "vitest";
import { orderStockNote, refundResultMessage } from "@/src/lib/shop/restockMessage";

describe("refundResultMessage", () => {
    it("says how many items were put back in stock", () => {
        expect(refundResultMessage({ status: "refunded", restocked: true, restockedUnits: 2 }, true)).toBe("Refunded. 2 items put back in stock.");
        expect(refundResultMessage({ status: "refunded", restocked: true, restockedUnits: 1 }, true)).toBe("Refunded. 1 item put back in stock.");
    });

    it("says so when the box was not ticked, so stock was left alone", () => {
        expect(refundResultMessage({ status: "refunded", restocked: false, restockedUnits: 0 }, false)).toBe(
            'Refunded. Stock not changed: "Put items back in stock" was not ticked.',
        );
    });

    it("says so when the products keep no stock number", () => {
        expect(refundResultMessage({ status: "refunded", restocked: true, restockedUnits: 0 }, true)).toBe(
            "Refunded. Stock not changed: none of these products keep a stock number.",
        );
    });

    it("says so when the order was already restocked", () => {
        expect(refundResultMessage({ status: "refunded", restocked: false, restockedUnits: 0 }, true)).toBe(
            "Refunded. Stock was already put back for this order.",
        );
    });

    it("explains a pending refund, with or without a restock waiting", () => {
        expect(refundResultMessage({ status: "refund_pending", restocked: false, restockedUnits: 0 }, true)).toBe(
            "Refund is pending. Stock will be put back when it completes; press Check refund status later.",
        );
        expect(refundResultMessage({ status: "refund_pending", restocked: false, restockedUnits: 0 }, false)).toBe(
            "Refund is pending. Press Check refund status later.",
        );
    });

    it("falls back to the plain result when an older server sends no unit count", () => {
        expect(refundResultMessage({ status: "refunded", restocked: true }, true)).toBe("Refunded. Stock was put back.");
        expect(refundResultMessage({ status: "refunded", restocked: false }, false)).toBe(
            'Refunded. Stock not changed: "Put items back in stock" was not ticked.',
        );
    });
});

describe("orderStockNote", () => {
    const refunded = (over: Record<string, unknown> = {}) => ({ payment: { status: "refunded" }, ...over });

    it("shows nothing until an order is refunded", () => {
        expect(orderStockNote({ payment: { status: "paid" } })).toBeNull();
        expect(orderStockNote({ payment: { status: "refund_pending" } })).toBeNull();
        expect(orderStockNote({})).toBeNull();
    });

    it("shows the units put back, once the count is recorded", () => {
        expect(orderStockNote(refunded({ stockRestored: true, stockRestoredUnits: 2 }))).toBe("2 items put back in stock");
        expect(orderStockNote(refunded({ stockRestored: true, stockRestoredUnits: 1 }))).toBe("1 item put back in stock");
    });

    it("says stock was not changed when nothing was restocked", () => {
        expect(orderStockNote(refunded())).toBe("Stock not changed");
        expect(orderStockNote(refunded({ stockRestored: true, stockRestoredUnits: 0 }))).toBe("Stock not changed (no stock number kept)");
    });

    it("is honest about an older refund that was restocked before counts were recorded", () => {
        expect(orderStockNote(refunded({ stockRestored: true }))).toBe("Restock was requested; the count was not recorded");
    });
});

describe("refundResultMessage when the restock choice is not known (a status check)", () => {
    it("reports units the server put back, and otherwise claims nothing", () => {
        expect(refundResultMessage({ status: "refunded", restocked: true, restockedUnits: 2 }, undefined)).toBe("Refunded. 2 items put back in stock.");
        expect(refundResultMessage({ status: "refunded", restocked: false, restockedUnits: 0 }, undefined)).toBe("Refunded.");
        expect(refundResultMessage({ status: "refund_pending", restocked: false, restockedUnits: 0 }, undefined)).toBe(
            "Refund is pending. Press Check refund status later.",
        );
    });
});
