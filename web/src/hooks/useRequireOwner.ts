"use client";

import { isAbortError } from "@/src/lib/errors";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import { canAccessDashboard } from "@/src/lib/auth/dashboardAccess";

/**
 * Gate for the owner dashboard pages (see canAccessDashboard for who is allowed).
 * Redirects to /login when signed out and to /restricted when the account is not allowed.
 * Returns true only when the dashboard may be shown.
 */
export const useRequireOwner = () => {
    const { user, isLoading: loading, role, roleLoading } = useAuth();
    const router = useRouter();
    const hasRedirected = useRef(false);
    const allowed = canAccessDashboard(user, role);

    useEffect(() => {
        const safePush = async (url: string) => {
            try {
                await router.push(url);
            } catch (err: unknown) {
                if (!isAbortError(err)) throw err;
            }
        };

        if (!loading && !roleLoading && !hasRedirected.current) {
            if (!user) {
                hasRedirected.current = true;
                safePush("/login");
            } else if (!allowed) {
                hasRedirected.current = true;
                safePush("/restricted");
            }
        }
    }, [user, allowed, loading, roleLoading, router]);

    return !loading && !roleLoading && allowed;
};
