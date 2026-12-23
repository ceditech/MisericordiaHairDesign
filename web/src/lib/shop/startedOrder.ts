/**
 * Remembers, in this browser, the shop order it last sent to payment, so that only this
 * browser empties its cart when that order is paid (not anyone who opens the order link).
 */
const KEY = "misericordia_hair_designs_shop_order";

export function rememberStartedOrder(orderId: string): void {
    try {
        localStorage.setItem(KEY, orderId);
    } catch {
        // Storage unavailable: the cart is simply kept.
    }
}

/** True once for the order this browser started; forgets it. */
export function takeStartedOrder(orderId: string): boolean {
    try {
        if (localStorage.getItem(KEY) !== orderId) return false;
        localStorage.removeItem(KEY);
        return true;
    } catch {
        return false;
    }
}
