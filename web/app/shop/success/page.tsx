"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button, Card, Badge } from "@/components/ui";
import { CONTACT_EMAIL } from "@/src/content/legal";
import { CheckCircle, ShoppingBag, ArrowRight, Printer, Share2 } from "lucide-react";
import { confirmShopOrder, type PublicShopOrder } from "@/src/lib/shop/confirmShopOrder";
import { useCart } from "@/src/lib/shop/cartStore";
import { PaymentSession } from "@/src/lib/payments/types";

function formatCents(cents: number) {
    return `$${(cents / 100).toFixed(2)}`;
}

/** Maps the server's customer-safe order summary to the shape this page renders. */
function toSession(order: PublicShopOrder, provider: string | null): PaymentSession {
    return {
        id: order.id,
        provider: (order.provider ?? provider ?? "stripe") as PaymentSession["provider"],
        choice: "full",
        amountCents: order.amountCents,
        currency: "USD",
        status: order.status === "paid" ? "success" : "pending",
        sessionType: "shop",
        shop: {
            items: order.items,
            customerEmail: "",
            customerName: order.customerName ?? undefined,
            fulfillmentType: order.fulfillmentType,
            shipping: order.shipping ? { ...order.shipping, shippingCostCents: order.totals?.shippingCents ?? 0 } : undefined,
        },
    } as PaymentSession;
}

/** What we know about the receipt email: never claims it was sent unless the server recorded that. */
function ReceiptStatus({ sent }: { sent: boolean | null }) {
    if (sent === true) return <>A confirmation receipt has been sent to your email.</>;
    const contact = <span className="font-bold">{CONTACT_EMAIL}</span>;
    if (sent === false) {
        return <>We couldn&rsquo;t email your receipt. Please print this page for your records, or contact us at {contact}.</>;
    }
    return <>Your receipt is on its way. If it doesn&rsquo;t arrive, contact us at {contact}.</>;
}

function ShopSuccessInner() {
    const searchParams = useSearchParams();
    const shopOrderId = searchParams.get("shopOrderId");
    const provider = searchParams.get("provider");
    const paypalToken = searchParams.get("token"); // PayPal appends its order id as `token` on return
    const { clearCart } = useCart();
    const [session, setSession] = useState<PaymentSession | null>(null);
    const [receiptSent, setReceiptSent] = useState<boolean | null>(null);
    const [stillProcessing, setStillProcessing] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const [loading, setLoading] = useState(Boolean(shopOrderId));
    const started = useRef(false);

    useEffect(() => {
        if (!shopOrderId) return;
        // Run once (React StrictMode runs effects twice in development; the PayPal capture must not repeat).
        if (started.current) return;
        started.current = true;

        confirmShopOrder({ shopOrderId, provider, paypalToken }).then((result) => {
            if (result.state === "paid") {
                setSession(toSession(result.order, provider));
                setReceiptSent(result.order.receiptSent ?? null);
                clearCart();
            } else if (result.state === "pending") {
                setSession(toSession(result.order, provider));
                setStillProcessing(true);
            } else if (result.state === "failed") {
                setFailure(result.message);
            }
            setLoading(false);
        });
    }, [shopOrderId, provider, paypalToken, clearCart]);

    const handlePrint = () => {
        window.print();
    };

    const handleShare = async () => {
        const shareData = {
            title: "Misericordia Hair Designs - Order Confirmation",
            text: `Check out my order from Misericordia Hair Designs! Order #${session?.id.slice(-6).toUpperCase()}`,
            url: window.location.href,
        };

        try {
            if (navigator.share) {
                await navigator.share(shareData);
            } else {
                await navigator.clipboard.writeText(window.location.href);
                alert("Link copied to clipboard!");
            }
        } catch (err) {
            console.error("Error sharing:", err);
        }
    };

    if (loading) {
        return (
            <main className="min-h-screen pt-32 pb-20 px-6 max-w-7xl mx-auto flex items-center justify-center">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-[#9F2D5C] border-t-transparent rounded-full animate-spin mx-auto mb-6"></div>
                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Confirming Order...</p>
                </div>
            </main>
        );
    }

    if (failure) {
        return (
            <main className="min-h-screen pt-32 pb-20 px-6 max-w-7xl mx-auto text-center">
                <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-4">We Couldn&apos;t Confirm Your Order</h1>
                <p className="text-slate-500 mb-4">{failure}</p>
                <p className="text-slate-500 mb-12">
                    If you were charged, please contact us at <span className="font-bold">{CONTACT_EMAIL}</span> and we will sort it out.
                </p>
                <Link
                    href="/products"
                    className="bg-[#9F2D5C] hover:bg-[#B8326A] text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg active:scale-95 inline-flex items-center justify-center"
                >
                    Return to Shop
                </Link>
            </main>
        );
    }

    if (session && stillProcessing) {
        return (
            <main className="min-h-screen pt-32 pb-20 px-6 max-w-7xl mx-auto text-center">
                <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-4">We&apos;re Confirming Your Payment</h1>
                <p className="text-slate-500 mb-4">
                    Your order <span className="font-bold">#{session.id.slice(-6).toUpperCase()}</span> is being processed. This can take a minute.
                </p>
                <p className="text-slate-500 mb-12">
                    Refresh this page shortly, or contact us at <span className="font-bold">{CONTACT_EMAIL}</span> if it does not update.
                </p>
            </main>
        );
    }

    if (!session || session.sessionType !== 'shop') {
        return (
            <main className="min-h-screen pt-32 pb-20 px-6 max-w-7xl mx-auto text-center">
                <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-4">Order Not Found</h1>
                <p className="text-slate-500 mb-12">We couldn&apos;t find an order associated with this session.</p>
                <Link
                    href="/products"
                    className="bg-[#9F2D5C] hover:bg-[#B8326A] text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg active:scale-95 inline-flex items-center justify-center"
                >
                    Return to Shop
                </Link>
            </main>
        );
    }

    const isShipping = session.shop?.fulfillmentType === 'shipping';
    const shipping = session.shop?.shipping;

    return (
        <main className="min-h-screen pt-32 pb-20 px-6 max-w-3xl mx-auto print:pt-10 print:pb-10">
            <div className="text-center mb-12 print:mb-6">
                <div className="w-24 h-24 rounded-[2.5rem] bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-8 shadow-xl shadow-emerald-500/10 scale-110 print:hidden">
                    <CheckCircle size={48} />
                </div>
                <Badge className="bg-emerald-500/10 text-emerald-600 border-none px-4 py-1.5 uppercase tracking-widest text-xs font-black mb-4 print:hidden">
                    Payment Successful
                </Badge>
                <h1 className="text-4xl sm:text-5xl font-black text-slate-900 dark:text-white mb-6 italic uppercase tracking-tighter">
                    Thank You for Your Order!
                </h1>
                <p className="text-lg text-slate-500 dark:text-slate-400">
                    Your order <span className="text-slate-900 dark:text-white font-bold">#{session.id.slice(-6).toUpperCase()}</span> has been confirmed. <ReceiptStatus sent={receiptSent} />
                </p>
            </div>

            <Card className="p-8 sm:p-12 rounded-[3rem] border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-950/10 relative overflow-hidden print:shadow-none print:border-none print:p-0">
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#9F2D5C]/5 rounded-bl-[5rem] -mr-16 -mt-16 print:hidden" />

                <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-10 italic border-b border-slate-100 dark:border-slate-800 pb-6">Order Details</h2>

                <div className="space-y-8 mb-12">
                    <div className="grid grid-cols-2 gap-8">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Order Status</p>
                            <span className="bg-emerald-500 text-white text-[10px] font-black px-3 py-1 rounded-lg uppercase tracking-wider">Paid</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Payment Method</p>
                            <p className="font-bold text-slate-900 dark:text-white uppercase text-sm">{session.provider}</p>
                        </div>
                    </div>

                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Total Paid</p>
                        <p className="text-5xl font-black text-[#9F2D5C] italic">{formatCents(session.amountCents)}</p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950/50 p-6 rounded-3xl border border-slate-100 dark:border-slate-800">
                        {isShipping ? (
                            <>
                                <div className="flex items-center gap-4 text-[#9F2D5C] mb-4">
                                    <ShoppingBag size={20} />
                                    <h3 className="font-black italic uppercase tracking-widest text-sm">Shipping Information</h3>
                                </div>
                                <div className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                                    <p className="font-bold text-slate-900 dark:text-white mb-1">Standard Shipping</p>
                                    <p>{shipping?.address}</p>
                                    <p>{shipping?.city}, {shipping?.state} {shipping?.zipCode}</p>
                                    <p className="mt-4 text-xs italic text-slate-500">Your items will be shipped within 1-2 business days.</p>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="flex items-center gap-4 text-[#9F2D5C] mb-4">
                                    <ShoppingBag size={20} />
                                    <h3 className="font-black italic uppercase tracking-widest text-sm">Pickup Information</h3>
                                </div>
                                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                                    Your essentials will be ready for pickup at <span className="text-slate-900 dark:text-white font-bold">MHDESIGNS&apos;s Braids (Manor, TX)</span> in roughly <span className="text-slate-900 dark:text-white font-bold">2-4 hours</span>. Please bring your order confirmation or ID.
                                </p>
                            </>
                        )}
                    </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-8 border-t border-slate-100 dark:border-slate-800 print:hidden">
                    <Link
                        href="/products"
                        className="w-full bg-[#9F2D5C] hover:bg-[#B8326A] text-white py-7 rounded-2xl flex items-center justify-center gap-3 font-black transition-all active:scale-[0.98]"
                    >
                        Keep Shopping
                        <ArrowRight size={18} />
                    </Link>
                    <div className="flex gap-2">
                        <Button 
                            variant="secondary" 
                            className="flex-1 py-7 rounded-2xl border-2 border-slate-100 dark:border-slate-800"
                            onClick={handlePrint}
                        >
                            <Printer size={18} />
                        </Button>
                        <Button 
                            variant="secondary" 
                            className="flex-1 py-7 rounded-2xl border-2 border-slate-100 dark:border-slate-800"
                            onClick={handleShare}
                        >
                            <Share2 size={18} />
                        </Button>
                    </div>
                </div>
            </Card>

            <div className="mt-12 text-center print:hidden">
                <p className="text-sm text-slate-400 font-medium">
                    Need help? Contact us at <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#9F2D5C] font-bold">{CONTACT_EMAIL}</a>
                </p>
            </div>
        </main>
    );
}

export default function ShopSuccessPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><h2 className="text-2xl font-black italic animate-pulse">Loading...</h2></div>}>
            <ShopSuccessInner />
        </Suspense>
    );
}
