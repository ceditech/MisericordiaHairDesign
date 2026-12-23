/**
 * The password a guest types while booking, held only in this page's memory.
 *
 * It carries over between /book and /checkout (client-side navigation) and is gone after a reload. It is never
 * written to storage. Only browser code calls these, so the value is never shared between server requests.
 */
let held = "";

export function holdBookingPassword(value: string): void {
    held = value;
}

export function heldBookingPassword(): string {
    return held;
}

export function forgetBookingPassword(): void {
    held = "";
}
