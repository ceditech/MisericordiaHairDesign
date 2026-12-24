import { NextResponse } from "next/server";
import { adminDb } from "@/src/lib/firebase/admin";
import { withUser } from "@/src/lib/auth/withAuth";
import { toCustomerOrder } from "@/src/lib/shop/customerOrder";

export const dynamic = "force-dynamic";

const MAX_ORDERS = 200;

/**
 * GET /api/shop/orders/mine
 * The signed-in customer's own shop orders (matched by the verified uid, never by email),
 * newest first. Orders that were never paid are left out. Served by the server so
 * `shopOrders` stays closed to browsers and needs no composite index.
 */
export const GET = withUser(async (_req, user) => {
    try {
        const snapshot = await adminDb.collection("shopOrders").where("userId", "==", user.uid).limit(MAX_ORDERS).get();
        const orders = snapshot.docs
            .filter((doc) => doc.data().status !== "pending_payment")
            .map((doc) => toCustomerOrder(doc.id, doc.data()))
            .sort((a, b) => (b.placedAt ?? "").localeCompare(a.placedAt ?? ""));
        return NextResponse.json({ success: true, orders });
    } catch (error) {
        console.error("[My Orders API] Failed to load orders:", error);
        return NextResponse.json({ success: false, error: "Failed to load orders" }, { status: 500 });
    }
});
