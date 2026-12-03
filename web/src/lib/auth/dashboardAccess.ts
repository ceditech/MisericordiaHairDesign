import { isSuperAdminEmail } from "@/src/lib/config/adminEmails";

/** Stored `users/{uid}.role` values that count as staff. Mirrors requireRole and firestore.rules isOwner(). */
const STAFF_ROLES = ["owner", "admin", "assistant"];

/**
 * Whether the signed-in account may open the owner dashboard: a staff role, or a super admin whose email is verified.
 * This only decides which screens to show. Data access is enforced by the API routes and the Firestore rules.
 */
export function canAccessDashboard(
    user: { email: string | null; emailVerified: boolean } | null | undefined,
    role: string | null | undefined
): boolean {
    if (!user) return false;
    if (role && STAFF_ROLES.includes(role)) return true;
    return user.emailVerified === true && isSuperAdminEmail(user.email);
}
