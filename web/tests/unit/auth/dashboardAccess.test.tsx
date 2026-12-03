// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";

// Who may open the owner dashboard. The pages are a convenience gate only: the API routes and Firestore rules
// enforce access to data. This test keeps the page gate in step with them.

const mocks = vi.hoisted(() => ({ push: vi.fn(), auth: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/src/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));

import { canAccessDashboard } from "@/src/lib/auth/dashboardAccess";
import { useRequireOwner } from "@/src/hooks/useRequireOwner";

const OWNER = "mariefleurekpe@gmail.com";
const user = (email: string, emailVerified = true) => ({ email, emailVerified });

describe("canAccessDashboard", () => {
    it.each(["owner", "admin", "assistant"])("allows the %s role", (role) => {
        expect(canAccessDashboard(user("staff@example.com", false), role)).toBe(true);
    });

    it("allows a super admin with a verified email, whatever the stored role", () => {
        for (const role of ["client", null]) {
            expect(canAccessDashboard(user(OWNER), role)).toBe(true);
            expect(canAccessDashboard(user("MarieFleurEkpe@Gmail.com"), role)).toBe(true);
        }
    });

    it("refuses a super admin address that is not verified (anyone can sign up with an address they do not own)", () => {
        expect(canAccessDashboard(user(OWNER, false), "client")).toBe(false);
    });

    it("refuses clients, strangers, unknown roles and signed-out visitors", () => {
        expect(canAccessDashboard(user("someone@example.com"), "client")).toBe(false);
        expect(canAccessDashboard(user("someone@example.com"), null)).toBe(false);
        expect(canAccessDashboard(user("someone@example.com"), "superuser")).toBe(false);
        expect(canAccessDashboard(null, "owner")).toBe(false);
    });
});

describe("useRequireOwner (dashboard page gate)", () => {
    const signedIn = (u: unknown, role: string | null, over = {}) => ({ user: u, role, isLoading: false, roleLoading: false, ...over });
    const run = () => renderHook(() => useRequireOwner());

    beforeEach(() => mocks.push.mockReset().mockResolvedValue(undefined));
    afterEach(() => {
        cleanup();
        window.history.replaceState({}, "", "/");
    });

    it("lets the verified owner account in even though its stored role is client", () => {
        mocks.auth = signedIn(user(OWNER), "client");
        expect(run().result.current).toBe(true);
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("lets an admin role in", () => {
        mocks.auth = signedIn(user("a@example.com"), "admin");
        expect(run().result.current).toBe(true);
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("sends a client to the restricted page", () => {
        mocks.auth = signedIn(user("c@example.com"), "client");
        expect(run().result.current).toBe(false);
        expect(mocks.push).toHaveBeenCalledWith("/restricted");
    });

    it("sends a signed-out visitor to the login page", () => {
        mocks.auth = signedIn(null, null);
        expect(run().result.current).toBe(false);
        expect(mocks.push).toHaveBeenCalledWith("/login");
    });

    it("waits while the account is still loading", () => {
        mocks.auth = signedIn(null, null, { isLoading: true, roleLoading: true });
        expect(run().result.current).toBe(false);
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("can no longer be skipped with ?demo=true", () => {
        window.history.replaceState({}, "", "/owner?demo=true");
        mocks.auth = signedIn(null, null);
        expect(run().result.current).toBe(false);
        expect(mocks.push).toHaveBeenCalledWith("/login");
    });
});
