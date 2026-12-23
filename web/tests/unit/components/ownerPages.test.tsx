// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import OverviewPage from "@/app/owner/page";
import AffiliatesPage from "@/app/owner/affiliates/page";
import AppointmentsPage from "@/app/owner/appointments/page";
import BlogPage from "@/app/owner/blog/page";
import InventoryPage from "@/app/owner/inventory/page";
import SalesPage from "@/app/owner/sales/page";
import StylesPage from "@/app/owner/styles/page";

// There is one owner dashboard: every owner page shows its screen, whatever the environment says.

const navigation = vi.hoisted(() => ({ redirect: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
    redirect: navigation.redirect,
    useRouter: () => ({ replace: navigation.replace }),
}));

vi.mock("@/src/components/owner/stitch/DashboardShell", () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div>,
}));
vi.mock("@/src/components/owner/stitch/StitchOverview", () => ({ default: () => <p>screen:overview</p> }));
vi.mock("@/src/components/owner/stitch/StitchAffiliates", () => ({ default: () => <p>screen:affiliates</p> }));
vi.mock("@/src/components/owner/stitch/StitchAppointments", () => ({ default: () => <p>screen:appointments</p> }));
vi.mock("@/src/components/owner/stitch/StitchBlog", () => ({ default: () => <p>screen:blog</p> }));
vi.mock("@/src/components/owner/stitch/StitchInventory", () => ({ default: () => <p>screen:inventory</p> }));
vi.mock("@/src/components/owner/stitch/StitchSales", () => ({ default: () => <p>screen:sales</p> }));
vi.mock("@/src/components/owner/stitch/StitchStyles", () => ({ default: () => <p>screen:styles</p> }));

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_OWNER_DASH_UI", ""));
afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
});

describe("owner pages", () => {
    it.each([
        ["overview", OverviewPage],
        ["affiliates", AffiliatesPage],
        ["appointments", AppointmentsPage],
        ["blog", BlogPage],
        ["inventory", InventoryPage],
        ["sales", SalesPage],
        ["styles", StylesPage],
    ])("shows the %s screen inside the dashboard, with no environment switch", (name, Page) => {
        render(<Page />);

        expect(screen.getByTestId("shell").textContent).toBe(`screen:${name}`);
        expect(navigation.redirect).not.toHaveBeenCalled();
        expect(navigation.replace).not.toHaveBeenCalled();
    });
});
