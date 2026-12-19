// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const authFetch = vi.hoisted(() => vi.fn());
vi.mock("@/src/lib/http/authFetch", () => ({ authFetch }));

import { RefundOrderButton } from "@/src/components/owner/stitch/RefundOrderButton";

const order = (paymentStatus?: string) => ({
    id: "shop_1",
    customerName: "Ann Lee",
    totalCents: 3882,
    payment: { provider: "stripe", status: paymentStatus },
});
const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });

beforeEach(() => {
    authFetch.mockReset();
    authFetch.mockResolvedValue(reply({ success: true, status: "refunded", restocked: false, restockedUnits: 0 }));
});
afterEach(cleanup);

const open = () => fireEvent.click(screen.getByRole("button", { name: /refund order/i }));

describe("RefundOrderButton", () => {
    it("is offered only for a paid order", () => {
        for (const status of ["pending_payment", "payment_review", "refunded", undefined]) {
            const { container } = render(<RefundOrderButton order={order(status)} onRefunded={() => {}} />);
            expect(container.textContent).toBe("");
            cleanup();
        }
        render(<RefundOrderButton order={order("paid")} onRefunded={() => {}} />);
        expect(screen.getByRole("button", { name: /refund order/i })).toBeTruthy();
    });

    it("asks for confirmation with the customer and amount; cancelling sends nothing", () => {
        render(<RefundOrderButton order={order("paid")} onRefunded={() => {}} />);
        open();
        expect(screen.getByText(/\$38\.82/)).toBeTruthy();
        expect(screen.getByText(/Ann Lee/)).toBeTruthy();
        expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
        fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
        expect(authFetch).not.toHaveBeenCalled();
        expect(screen.queryByRole("checkbox")).toBeNull();
    });

    it("sends the order id and the restock choice, then reports the new status", async () => {
        const onRefunded = vi.fn();
        render(<RefundOrderButton order={order("paid")} onRefunded={onRefunded} />);
        open();
        fireEvent.click(screen.getByRole("checkbox"));
        authFetch.mockResolvedValue(reply({ success: true, status: "refunded", restocked: true, restockedUnits: 2 }));
        fireEvent.click(screen.getByRole("button", { name: /send refund/i }));
        await waitFor(() => expect(onRefunded).toHaveBeenCalledWith("refunded", "Refunded. 2 items put back in stock."));
        expect(authFetch).toHaveBeenCalledTimes(1);
        const [url, init] = authFetch.mock.calls[0];
        expect(url).toBe("/api/admin/shop-orders/refund");
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body)).toEqual({ orderId: "shop_1", restock: true });
    });

    it("shows why a refund did not go through and does not report success", async () => {
        authFetch.mockResolvedValue(reply({ success: false, error: "The refund did not go through: no funds" }, false));
        const onRefunded = vi.fn();
        render(<RefundOrderButton order={order("paid")} onRefunded={onRefunded} />);
        open();
        fireEvent.click(screen.getByRole("button", { name: /send refund/i }));
        expect(await screen.findByText(/no funds/)).toBeTruthy();
        expect(onRefunded).not.toHaveBeenCalled();
    });

    it("offers only a status check while a refund is pending", async () => {
        const onRefunded = vi.fn();
        render(<RefundOrderButton order={order("refund_pending")} onRefunded={onRefunded} />);
        expect(screen.queryByRole("button", { name: /refund order/i })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /check refund status/i }));
        // A status check has no restock box: the message claims nothing the server did not report.
        await waitFor(() => expect(onRefunded).toHaveBeenCalledWith("refunded", "Refunded."));
    });

    it("tells the owner when the box was left unticked, so stock stays as it was", async () => {
        const onRefunded = vi.fn();
        render(<RefundOrderButton order={order("paid")} onRefunded={onRefunded} />);
        open();
        fireEvent.click(screen.getByRole("button", { name: /send refund/i }));
        await waitFor(() =>
            expect(onRefunded).toHaveBeenCalledWith("refunded", 'Refunded. Stock not changed: "Put items back in stock" was not ticked.'),
        );
    });
});
