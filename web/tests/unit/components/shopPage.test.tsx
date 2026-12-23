// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProductsPage from "@/app/products/page";

const own = (name: string) => `https://storage.googleapis.com/misericordiahairdesign.firebasestorage.app/products/${name}.jpg`;
const DEAD = "https://images.unsplash.com/photo-dead";

// A product as an earlier dashboard upload left it: the new photo is only in `imageUrl`.
const stored = {
    id: "p1", name: "Silk Bonnet", category: "Accessories", priceCents: 1500, shortDescription: "Soft",
    fullDescription: "Soft", stockStatus: "in_stock", images: [DEAD], imageUrl: own("uploaded"),
};

const addToCart = vi.fn();
vi.mock("@/src/lib/firebase/ownerService", () => ({
    subscribeToProducts: (callback: (products: unknown[]) => void) => {
        callback([stored]);
        return () => {};
    },
}));
vi.mock("@/src/lib/shop/cartStore", () => ({ useCart: () => ({ addToCart }) }));
vi.mock("@/components/ui", () => {
    const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
    return {
        useToast: () => ({ showToast: vi.fn() }),
        Button: ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
        Card: Box, Badge: Box, Input: () => <input />, Skeleton: Box,
    };
});

afterEach(cleanup);

const sources = (root: HTMLElement) => [...root.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? ""));

describe("shop page pictures", () => {
    it("shows the uploaded photo on the card, not the link it replaced", () => {
        const view = render(<ProductsPage />);
        expect(sources(view.container).join(" ")).toContain("uploaded.jpg");
        expect(sources(view.container).join(" ")).not.toContain("photo-dead");
    });

    it("shows it in the pop-up and hands it to the cart", () => {
        const view = render(<ProductsPage />);
        fireEvent.click(screen.getByText("View Details"));
        expect(sources(view.baseElement).filter((s) => s.includes("uploaded.jpg")).length).toBeGreaterThanOrEqual(2);
        expect(sources(view.baseElement).join(" ")).not.toContain("photo-dead");

        fireEvent.click(screen.getByText(/Add to Cart/));
        expect(addToCart.mock.calls[0][0].images[0]).toBe(own("uploaded"));
    });
});
