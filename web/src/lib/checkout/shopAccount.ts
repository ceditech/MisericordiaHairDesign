import { errorCode } from "@/src/lib/errors";

export interface ShopAccountCustomer {
    name: string;
    email: string;
    phone: string;
    password: string;
}

interface ShopAccountDeps {
    signUp: (email: string, password: string) => Promise<{ user: { uid: string } }>;
    /** Writes the new user's profile document. */
    writeProfile: (uid: string, customer: ShopAccountCustomer) => Promise<void>;
}

const AS_GUEST = "untick \u201cCreate an account\u201d to pay as a guest";

/**
 * Creates the account a shop guest asked for, before their order is made so the order belongs to it.
 * Unlike booking, a failure stops the checkout with a message: the buyer asked for an account, so they are told.
 */
export async function createShopAccount(customer: ShopAccountCustomer, deps: ShopAccountDeps): Promise<void> {
    let uid: string;
    try {
        uid = (await deps.signUp(customer.email.trim(), customer.password)).user.uid;
    } catch (error) {
        const code = errorCode(error);
        if (code === "auth/email-already-in-use") {
            throw new Error(`An account with this email already exists. Log in, or ${AS_GUEST}.`);
        }
        if (code === "auth/invalid-email") throw new Error("The email provided is invalid. Please double-check it.");
        console.error("[ShopCheckout] Account creation failed:", code);
        throw new Error(`We couldn\u2019t create your account. Try again, or ${AS_GUEST}.`);
    }
    try {
        await deps.writeProfile(uid, customer);
    } catch (error) {
        // The account exists and is signed in; the order still belongs to it.
        console.error("[ShopCheckout] Profile could not be saved:", error);
    }
}
