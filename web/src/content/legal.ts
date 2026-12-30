// ─── Single Source of Truth: Legal / Policy Constants ─────────────────────────
// Import these everywhere policy text appears so wording stays consistent.

export const LAST_UPDATED = "3/26/2026";
export const CONTACT_EMAIL = "mariefleurekpe@gmail.com";
export const CONTACT_PHONE = "(945) 275-4778";
/** `href` for a tap-to-call link to CONTACT_PHONE. */
export const CONTACT_PHONE_TEL = "tel:+19452754778";
export const LOCATION = "Dallas, TX";
// Public street address only. This repository is public: never add building access details.
export const FULL_ADDRESS = "1810 Commerce Street, Dallas, TX 75201";
/** Latitude and longitude of FULL_ADDRESS, for the map pin. Change the two together. */
export const MAP_COORDINATES: [number, number] = [32.78048, -96.796];
export const BUSINESS_NAME = "Misericordia Hair Design";

// ─── Deposit ──────────────────────────────────────────────────────────────────
export const DEPOSIT_AMOUNT = "$50";
export const DEPOSIT_AMOUNT_CENTS = 5000;

/** Canonical deposit policy text — use everywhere. */
export const DEPOSIT_POLICY =
    "$50 deposit is non-refundable and applied to your service total.";

// ─── Cancellation ─────────────────────────────────────────────────────────────

/** Canonical cancellation policy text — use everywhere. */
export const CANCELLATION_POLICY = "Cancellations made less than 24 hours before the appointment are subject to a fee up to the deposit amount.";
export const PRICE_NOTE_POLICY = "The amount shown reflects the service and options selected on this website. If you request additional work, added complexity, or refinements beyond what’s selected (for example, extra density, custom parting, significant length changes, added styling, detangling, or special accommodations), the final price may increase at the stylist’s discretion. Any adjustments will be discussed with you before the service begins."
