import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The demo records the dashboard used to hide behind a "Show Seed Data" switch were deleted from the live
// database (5 Dec 2026), so the switch and the filters behind it are gone. The owner subscriptions deliver
// every document they are given.

const state = vi.hoisted(() => ({
    docs: [] as Array<{ id: string; data: Record<string, unknown> }>,
    collections: [] as string[],
}));

vi.mock("firebase/firestore", () => ({
    collection: (_db: unknown, name: string) => {
        state.collections.push(name);
        return { name };
    },
    query: (...parts: unknown[]) => parts[0],
    orderBy: () => ({}),
    limit: () => ({}),
    doc: () => ({}),
    updateDoc: async () => {},
    serverTimestamp: () => "TS",
    onSnapshot: (_q: unknown, next: (snap: unknown) => void) => {
        next({ docs: state.docs.map((d) => ({ id: d.id, data: () => d.data })) });
        return () => {};
    },
}));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}) }));

import { subscribeToBookingDrafts, subscribeToBookings } from "@/src/lib/firebase/owner/bookings";
import { subscribeToShopOrders } from "@/src/lib/firebase/owner/shop";

beforeEach(() => {
    state.collections = [];
    state.docs = [
        { id: "real_1", data: { clientName: "Ann" } },
        { id: "old_flagged", data: { clientName: "Flagged", isSeedData: true } },
    ];
});

type Row = { id: string };

function firstDelivery(subscribe: (cb: (rows: Row[]) => void) => unknown): Row[] {
    let rows: Row[] = [];
    subscribe((r) => {
        rows = r;
    });
    return rows;
}

describe("owner subscriptions deliver every document (no seed-data filter)", () => {
    it("bookings", () => {
        const rows = firstDelivery((cb) => subscribeToBookings(cb));
        expect(rows.map((r) => r.id)).toEqual(["real_1", "old_flagged"]);
    });

    it("booking drafts", () => {
        const rows = firstDelivery((cb) => subscribeToBookingDrafts(cb));
        expect(rows.map((r) => r.id)).toEqual(["real_1", "old_flagged"]);
    });

    it("shop orders", () => {
        const rows = firstDelivery((cb) => subscribeToShopOrders(cb));
        expect(rows.map((r) => r.id)).toEqual(["real_1", "old_flagged"]);
    });
});

describe("the Show Seed Data switch is gone", () => {
    const web = resolve(__dirname, "../../..");
    const GONE = [/includeSeedData/, /showSeedData/, /Show Seed Data/];

    function sources(dir: string): string[] {
        if (!existsSync(dir)) return [];
        return readdirSync(dir).flatMap((name) => {
            const full = join(dir, name);
            if (statSync(full).isDirectory()) return ["node_modules", ".next"].includes(name) ? [] : sources(full);
            return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [full] : [];
        });
    }

    it("no app, component or library file mentions the switch or its filter parameter", () => {
        const offenders = ["app", "src", "components"]
            .flatMap((dir) => sources(join(web, dir)))
            .filter((file) => {
                const text = readFileSync(file, "utf8");
                return GONE.some((pattern) => pattern.test(text));
            })
            .map((file) => relative(web, file).replace(/\\/g, "/"));
        expect(offenders).toEqual([]);
    });
});
