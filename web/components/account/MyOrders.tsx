"use client";

import { useEffect, useState } from "react";
import { Card, Badge } from "@/components/ui";
import { authFetch } from "@/src/lib/http/authFetch";
import type { CustomerOrder } from "@/src/lib/shop/customerOrder";

const placed = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";

/** The signed-in customer's shop orders. */
export function MyOrders() {
    const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const res = await authFetch("/api/shop/orders/mine");
                if (!res.ok) throw new Error(`Failed to load orders (${res.status})`);
                const data = (await res.json()) as { orders?: CustomerOrder[] };
                if (active) setOrders(data.orders ?? []);
            } catch (error) {
                console.error("Error fetching orders:", error);
                if (active) setFailed(true);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    return (
        <section className="pt-8 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">My Orders</h2>
            {failed ? (
                <p className="text-slate-500">We couldn&rsquo;t load your orders. Refresh the page to try again.</p>
            ) : orders === null ? (
                <p className="text-slate-500">Loading your orders...</p>
            ) : orders.length === 0 ? (
                <p className="text-slate-500">No orders yet.</p>
            ) : (
                <ul className="space-y-4">
                    {orders.map((order) => (
                        <li key={order.id}>
                            <Card className="p-6 rounded-3xl border-slate-200 dark:border-slate-800">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                                    <h3 className="font-black text-slate-900 dark:text-white">Order #{order.reference}</h3>
                                    <Badge>{order.statusLabel}</Badge>
                                </div>
                                <p className="text-sm text-slate-500 mb-3">
                                    {placed(order.placedAt)} &middot; {order.fulfillmentType === "shipping" ? "Shipping" : "Pickup"}
                                </p>
                                <ul className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                                    {order.items.map((item, i) => (
                                        <li key={i}>{`${item.quantity} \u00d7 ${item.name}`}</li>
                                    ))}
                                </ul>
                                <p className="font-black text-[#9F2D5C]">${(order.totalCents / 100).toFixed(2)}</p>
                            </Card>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
