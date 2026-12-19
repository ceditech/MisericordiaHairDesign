"use client";

import React, { useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { authFetch } from "@/src/lib/http/authFetch";
import { refundResultMessage } from "@/src/lib/shop/restockMessage";

export type RefundedStatus = "refunded" | "refund_pending";

interface Props {
    order: {
        id: string;
        customerName?: string;
        totalCents?: number;
        total?: number;
        payment?: { status?: string; provider?: string };
    };
    onRefunded: (status: RefundedStatus, message: string) => void;
}

/**
 * The refund action on an order. Offered only for an order the server marked as paid; a pending refund
 * can only be checked. The server decides the amount and does the refund.
 */
export function RefundOrderButton({ order, onRefunded }: Props) {
    const [confirming, setConfirming] = useState(false);
    const [restock, setRestock] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const paymentStatus = order.payment?.status;
    if (paymentStatus !== "paid" && paymentStatus !== "refund_pending") return null;

    const amount = `$${(order.totalCents != null ? order.totalCents / 100 : (order.total ?? 0)).toFixed(2)}`;
    const provider = order.payment?.provider === "paypal" ? "PayPal" : "Stripe";

    const send = async () => {
        setSending(true);
        setError(null);
        try {
            const res = await authFetch("/api/admin/shop-orders/refund", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: order.id, restock }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                setError(data.error || "The refund did not go through.");
                return;
            }
            setConfirming(false);
            // A status check on a pending refund has no box, so the owner's choice is unknown there.
            const choice = paymentStatus === "refund_pending" ? undefined : restock;
            onRefunded(data.status, refundResultMessage(data, choice));
        } catch {
            setError("Could not reach the server. Check the order before trying again.");
        } finally {
            setSending(false);
        }
    };

    const quiet = "w-full py-3 text-xs font-bold rounded-2xl transition-all flex items-center justify-center gap-1.5 disabled:opacity-50";
    const spinner = sending ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />;

    return (
        <div className="space-y-2">
            {paymentStatus === "refund_pending" ? (
                <button disabled={sending} onClick={send} className={`${quiet} text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20`}>
                    {spinner} Check refund status
                </button>
            ) : !confirming ? (
                <button onClick={() => { setConfirming(true); setRestock(false); setError(null); }} className={`${quiet} text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20`}>
                    <RotateCcw size={14} /> Refund order
                </button>
            ) : (
                <div className="space-y-3 p-4 rounded-2xl border border-red-200 dark:border-red-900/50">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {`Refund ${amount} to ${order.customerName || "the customer"}?`}
                    </p>
                    <p className="text-[11px] text-slate-500">The whole payment goes back through {provider}. This cannot be undone.</p>
                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="mt-0.5" />
                        <span>Put items back in stock. Leave unticked for orders placed before 4 Dec 2026, which never lowered it.</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                        <button disabled={sending} onClick={() => setConfirming(false)} className={`${quiet} bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300`}>
                            Cancel
                        </button>
                        <button disabled={sending} onClick={send} className={`${quiet} bg-red-600 text-white hover:bg-red-700`}>
                            {spinner} Send refund
                        </button>
                    </div>
                </div>
            )}
            {error && <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">{error}</p>}
        </div>
    );
}
