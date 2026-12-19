import { describe, expect, it } from "vitest";
import { paymentProviderLabel } from "@/src/lib/shop/paymentLabel";

describe("paymentProviderLabel", () => {
    it("names Stripe and PayPal from the provider the server recorded", () => {
        expect(paymentProviderLabel({ payment: { provider: "stripe" } })).toBe("Stripe");
        expect(paymentProviderLabel({ payment: { provider: "paypal" } })).toBe("PayPal");
    });

    it("ignores the case of the provider", () => {
        expect(paymentProviderLabel({ payment: { provider: "PayPal" } })).toBe("PayPal");
        expect(paymentProviderLabel({ payment: { provider: "STRIPE" } })).toBe("Stripe");
    });

    it("prefers the recorded provider over free text in paymentMethod", () => {
        expect(paymentProviderLabel({ paymentMethod: "Stripe", payment: { provider: "paypal" } })).toBe("PayPal");
    });

    it("works out the provider from the payment ids when no provider is stored", () => {
        expect(paymentProviderLabel({ payment: { paypalOrderId: "5O190127TN364715T" } })).toBe("PayPal");
        expect(paymentProviderLabel({ payment: { stripeSessionId: "cs_test_a1" } })).toBe("Stripe");
    });

    it("falls back to paymentMethod text, then to Unknown, and never guesses Stripe", () => {
        expect(paymentProviderLabel({ paymentMethod: "Cash" })).toBe("Cash");
        expect(paymentProviderLabel({})).toBe("Unknown");
        expect(paymentProviderLabel({ payment: {} })).toBe("Unknown");
        expect(paymentProviderLabel({ paymentMethod: "  ", payment: { provider: "" } })).toBe("Unknown");
    });

    it("shows an unrecognised provider as it was stored", () => {
        expect(paymentProviderLabel({ payment: { provider: "square" } })).toBe("square");
    });
});
