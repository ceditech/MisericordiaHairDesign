import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/src/lib/firebase/admin";
import { withAuth } from "@/src/lib/auth/withAuth";
import { HttpError } from "@/src/lib/http/HttpError";
import { refundShopOrder } from "@/src/lib/shop/refundShopOrder";

export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/**
 * POST /api/admin/shop-orders/refund  { orderId, restock? }
 * Refunds a paid shop order in full through Stripe or PayPal. Owners (and super admins) only.
 * The amount is never read from the request.
 */
export const POST = withAuth(["owner"], async (req: NextRequest, auth) => {
    const body = (await req.json().catch(() => null)) as { orderId?: unknown; restock?: unknown } | null;
    const orderId = body?.orderId;
    if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(orderId)) return bad("Missing or invalid order id");

    try {
        const result = await refundShopOrder(adminDb, { orderId, restock: body?.restock === true, by: auth.uid });
        return NextResponse.json({ success: true, ...result });
    } catch (error) {
        if (error instanceof HttpError) throw error; // withAuth turns it into a JSON response
        console.error("[Shop Refund] Failed:", error instanceof Error ? error.message : "unknown error");
        return bad("Could not record the refund. Check the payment in Stripe or PayPal before trying again.", 500);
    }
});
