// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Product } from "@/src/data/products";
import { ProductModal } from "@/components/Shop/ProductModal";

vi.mock("@/src/lib/shop/cartStore", () => ({ useCart: () => ({ addToCart: vi.fn() }) }));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: vi.fn() }),
    Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

afterEach(cleanup);

const own = (name: string) => `https://storage.googleapis.com/misericordiahairdesign.firebasestorage.app/products/${name}.jpg`;
const product = {
    id: "p1", name: "Silk Bonnet", category: "Accessories", priceCents: 1500, description: "Soft", stockStatus: "in_stock",
    images: [own("front"), own("back")], features: [], rating: 5, reviews: 1,
} as unknown as Product;

describe("ProductModal images", () => {
    it("shows the first photo large and one thumbnail per photo", () => {
        const view = render(<ProductModal product={product} isOpen onClose={() => {}} />);
        expect((screen.getByAltText("Silk Bonnet") as HTMLImageElement).getAttribute("src")).toContain("front.jpg");
        expect(view.container.querySelectorAll('img[alt=""]')).toHaveLength(2);
    });

    it("changes the large photo when a thumbnail is clicked", () => {
        const view = render(<ProductModal product={product} isOpen onClose={() => {}} />);
        const second = view.container.querySelectorAll('img[alt=""]')[1].closest("button") as HTMLElement;
        fireEvent.click(second);
        expect((screen.getByAltText("Silk Bonnet") as HTMLImageElement).getAttribute("src")).toContain("back.jpg");
    });
});

describe("image fade styles", () => {
    const css = readFileSync(resolve(__dirname, "../../../app/globals.css"), "utf8").replace(/\r\n/g, "\n");

    it("fades from transparent to the image's own opacity, so dimmed images do not flash brighter", () => {
        const keyframes = css.match(/@keyframes app-image-fade \{([\s\S]*?)\n\}/)?.[1] ?? "";
        expect(keyframes).toContain("from");
        expect(keyframes).not.toMatch(/\bto\b|100%/);
    });
});

describe("shop image files", () => {
    const read = (path: string) => readFileSync(resolve(__dirname, "../../..", path), "utf8");

    it("do not point at local files that are missing", () => {
        for (const file of ["app/shop/checkout/page.tsx", "app/cart/page.tsx", "app/products/page.tsx", "components/Shop/ProductModal.tsx"]) {
            for (const [, local] of read(file).matchAll(/src="(\/[^"]+)"/g)) {
                expect(() => readFileSync(resolve(__dirname, "../../../public", `.${local}`)), `${file}: ${local}`).not.toThrow();
            }
        }
    });
});
