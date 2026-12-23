/**
 * Shared BookingDraft module
 * Used by both /book (wizard) and /checkout pages.
 */

import { forgetBookingPassword, holdBookingPassword } from "@/src/lib/bookings/bookingPassword";

export const DRAFT_KEY = "dedes_booking_draft";

export interface BookingDraft {
    styleId?: string;
    sizeId?: string;
    lengthId?: string;
    washingAddon?: boolean;
    takeDownAddon?: boolean;
    currentStep: number;
    date: string;
    time: string;
    name: string;
    email: string;
    phone: string;
    notes: string;
    /** Base64 data-URL — raw File object is not serializable */
    photoPreview?: string;
    photoUrl?: string; // after uploading to Storage
    // Account creation. The password itself is never part of the saved draft (see bookings/bookingPassword).
    passwordEntered?: boolean;
    createAccount?: boolean;
}

/** A draft with the password alongside: in memory for account creation, or as older versions stored it. */
export type DraftWithPassword = BookingDraft & { password?: string };

export function saveDraft(draft: BookingDraft): void {
    try {
        const safe: DraftWithPassword = { ...draft };
        delete safe.password;
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(safe));
    } catch { /* quota exceeded – silently ignore */ }
}

export function loadDraft(): BookingDraft | null {
    try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (!raw) return null;
        const draft = JSON.parse(raw) as DraftWithPassword;
        if (draft.password !== undefined) {
            // Saved by an older version of the page: move the password to memory and rewrite the draft without it.
            if (draft.password) {
                holdBookingPassword(draft.password);
                draft.passwordEntered = true;
            }
            delete draft.password;
            saveDraft(draft);
        }
        return draft;
    } catch {
        return null;
    }
}

export function clearDraft(): void {
    forgetBookingPassword();
    try { 
        sessionStorage.removeItem(DRAFT_KEY);
        sessionStorage.removeItem("checkoutDraftId");
    } catch { /* ignore */ }
}

/** Returns true if the draft has enough data to proceed to checkout */
export function isDraftValid(draft: BookingDraft | null): draft is BookingDraft {
    if (!draft) return false;
    return !!(draft.styleId && draft.date && draft.time && draft.name && draft.email && draft.phone);
}

/** Draft fields that must never be written to Firestore (secrets and bulky client-only data). */
const NON_PERSISTED_FIELDS = new Set(["password", "passwordEntered", "createAccount", "photoPreview", "inspirationPhoto"]);

/**
 * Returns a copy of the draft that is safe to store in Firestore: no password,
 * account-creation flags or raw photo data URL, and no undefined values.
 * Does not mutate the input.
 */
export function sanitizeDraftForPersistence(draft: BookingDraft): Record<string, unknown> {
    const safe: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(draft)) {
        if (NON_PERSISTED_FIELDS.has(key) || value === undefined) continue;
        safe[key] = value;
    }
    return safe;
}

/**
 * Creates an unguessable draft id. The id acts as the capability for the
 * confirmation lookup, so it must not be predictable.
 */
export function newDraftId(): string {
    return `draft_${crypto.randomUUID()}`;
}

// ─── Confirmed booking (persisted to localStorage for success page) ──────────

const CONFIRMED_KEY = "dedes_confirmed_booking";

export interface ConfirmedBooking {
    styleName: string;
    sizeName?: string;
    lengthName?: string;
    washingAddon?: boolean;
    takeDownAddon?: boolean;
    duration: string;
    price: string;
    date: string;
    time: string;
    clientName: string;
    clientEmail: string;
    clientPhone: string;
    amountPaidLabel: string;
    paymentChoice: "deposit" | "full";
    provider: "stripe" | "paypal";
    draftId?: string;
}

export function saveConfirmedBooking(booking: ConfirmedBooking): void {
    try {
        localStorage.setItem(CONFIRMED_KEY, JSON.stringify(booking));
    } catch { /* ignore */ }
}

export function loadConfirmedBooking(): ConfirmedBooking | null {
    try {
        const raw = localStorage.getItem(CONFIRMED_KEY);
        return raw ? (JSON.parse(raw) as ConfirmedBooking) : null;
    } catch {
        return null;
    }
}

export function clearConfirmedBooking(): void {
    try { localStorage.removeItem(CONFIRMED_KEY); } catch { /* ignore */ }
}
