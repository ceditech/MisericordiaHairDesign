import { errorCode, errorMessage } from "@/src/lib/errors";
import type { BookingDraft, DraftWithPassword } from "@/src/lib/bookingDraft";

interface AccountCreationDeps {
    signUp: (email: string, password: string) => Promise<{ user: { uid: string } }>;
    /** Writes the new user's profile document. */
    writeProfile: (uid: string, draft: BookingDraft) => Promise<void>;
}

/** The visitor asked for an account and none was made. The page offers to log in or to continue as a guest. */
export class AccountNotCreatedError extends Error {
    constructor(readonly reason: "email-in-use" | "failed") {
        super(reason === "email-in-use"
            ? "This email already has an account. Log in to add this booking to it, or continue as a guest."
            : "We couldn't create your account. Try again, log in, or continue as a guest.");
        this.name = "AccountNotCreatedError";
    }
}

/**
 * Creates an account for a guest who asked for one at booking time. Returns the new user's id, or null when the
 * visitor did not ask for one.
 *
 * A failed sign-up stops the booking before payment, so nobody is booked as a guest without knowing. An invalid
 * email throws its own message; anything else throws AccountNotCreatedError.
 */
export async function attemptAccountCreation(isSignedIn: boolean, draft: DraftWithPassword, deps: AccountCreationDeps): Promise<string | null> {
    if (isSignedIn || !draft.createAccount || !draft.password) return null;

    let uid: string | null = null;
    try {
        const credential = await deps.signUp(draft.email, draft.password);
        uid = credential.user.uid;
        await deps.writeProfile(uid, draft);
    } catch (err: unknown) {
        const code = errorCode(err);
        if (code === "auth/email-already-in-use") throw new AccountNotCreatedError("email-in-use");
        if (code === "auth/invalid-email") throw new Error("The email provided is invalid. Please double-check it.");
        console.error("[Checkout] Account creation failed:", code, errorMessage(err, ""));
        if (!uid) throw new AccountNotCreatedError("failed");
    }
    // If the account was created but its profile write failed, the booking still links to the new user.
    return uid;
}
