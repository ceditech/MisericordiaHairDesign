// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const service = vi.hoisted(() => ({
    products: [] as Array<Record<string, unknown>>,
    upsertProduct: vi.fn(),
    deleteProduct: vi.fn(),
    uploadFile: vi.fn(),
}));

vi.mock("@/src/lib/firebase/ownerService", () => ({
    subscribeToProducts: (cb: (p: unknown[]) => void) => {
        cb(service.products);
        return () => {};
    },
    upsertProduct: service.upsertProduct,
    deleteProduct: service.deleteProduct,
    uploadFile: service.uploadFile,
}));
vi.mock("@/components/ui/AppImage", () => ({
    // eslint-disable-next-line @next/next/no-img-element
    AppImage: ({ src, alt }: { src: string; alt?: string }) => <img src={src} alt={alt ?? ""} />,
}));

import StitchInventory from "@/src/components/owner/stitch/StitchInventory";

// The shape of the live products that have no stock number: storefront fields only.
const oil = {
    id: "organic-body-glimmer-oil",
    name: "Organic Sun-Kissed Body Glimmer Oil",
    category: "Beauty",
    shortDescription: "Get that effortless golden glow.",
    fullDescription: "Long text",
    priceCents: 2800,
    images: ["https://img.example/oil.jpg"],
    stockStatus: "in_stock",
    rating: 5,
    tags: ["glow"],
};
const edge = {
    id: "dedes-edge",
    name: "Edge Control",
    category: "Gels & Edge Control",
    description: "Old",
    shortDescription: "Holds edges",
    price: 15,
    priceCents: 1500,
    stock: 88,
    stockStatus: "in_stock",
    imageUrl: "https://img.example/edge.jpg",
    images: ["https://img.example/edge.jpg"],
};

beforeEach(() => {
    service.products = [oil, edge];
    service.upsertProduct.mockReset();
    service.upsertProduct.mockResolvedValue(undefined);
    service.deleteProduct.mockReset();
    service.deleteProduct.mockResolvedValue(undefined);
    service.uploadFile.mockReset();
    service.uploadFile.mockResolvedValue("https://img.example/uploaded.jpg");
});
afterEach(cleanup);

const card = (name: string) => screen.getByRole("heading", { name }).closest("div.p-6") as HTMLElement;
const openEdit = (name: string) => fireEvent.click(within(card(name)).getByRole("button", { name: /edit/i }));
const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

describe("inventory cards", () => {
    it("shows Not tracked, and no Low badge, for a product with no stock number", () => {
        render(<StitchInventory />);
        expect(within(card("Organic Sun-Kissed Body Glimmer Oil")).getByText("Not tracked")).toBeTruthy();
        expect(within(card("Organic Sun-Kissed Body Glimmer Oil")).queryByText(/^low$/i)).toBeNull();
        expect(within(card("Edge Control")).getByText("88 in stock")).toBeTruthy();
        expect(within(card("Organic Sun-Kissed Body Glimmer Oil")).getByText("$28.00")).toBeTruthy();
    });
});

describe("edit form", () => {
    it("opens filled in for a product that only has the storefront fields", () => {
        render(<StitchInventory />);
        openEdit("Organic Sun-Kissed Body Glimmer Oil");
        expect(field(/product name/i).value).toBe("Organic Sun-Kissed Body Glimmer Oil");
        expect(field(/description/i).value).toBe("Get that effortless golden glow.");
        expect(field(/category/i).value).toBe("Beauty");
        expect(field(/price/i).value).toBe("28");
        expect(field(/stock quantity/i).value).toBe("");
        expect(screen.getByText(/upload new image to replace/i)).toBeTruthy();
    });

    it("saves the edit without sending undefined, then closes", async () => {
        render(<StitchInventory />);
        openEdit("Organic Sun-Kissed Body Glimmer Oil");
        fireEvent.change(field(/stock quantity/i), { target: { value: "20" } });
        fireEvent.change(field(/description/i), { target: { value: "New glow text" } });
        save();
        await waitFor(() => expect(service.upsertProduct).toHaveBeenCalledTimes(1));
        const sent = service.upsertProduct.mock.calls[0][0] as Record<string, unknown>;
        expect(sent).toMatchObject({
            id: "organic-body-glimmer-oil",
            shortDescription: "New glow text",
            priceCents: 2800,
            stock: 20,
            stockStatus: "in_stock",
        });
        expect(Object.values(sent).includes(undefined)).toBe(false);
        expect("rating" in sent || "tags" in sent || "fullDescription" in sent).toBe(false);
        await waitFor(() => expect(screen.queryByRole("button", { name: /save changes/i })).toBeNull());
    });

    it("uploads a new picture and saves it in both image fields", async () => {
        render(<StitchInventory />);
        openEdit("Edge Control");
        const file = new File(["x"], "new.png", { type: "image/png" });
        fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
        save();
        await waitFor(() => expect(service.upsertProduct).toHaveBeenCalled());
        expect(service.uploadFile).toHaveBeenCalledTimes(1);
        expect(service.upsertProduct.mock.calls[0][0]).toMatchObject({
            imageUrl: "https://img.example/uploaded.jpg",
            images: ["https://img.example/uploaded.jpg"],
        });
    });

    it("shows the reason and stays open when the save fails", async () => {
        service.upsertProduct.mockRejectedValue(new Error("Missing or insufficient permissions."));
        render(<StitchInventory />);
        openEdit("Edge Control");
        save();
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toMatch(/could not save/i);
        expect(alert.textContent).toMatch(/Missing or insufficient permissions/);
        expect(screen.getByRole("button", { name: /save changes/i })).toBeTruthy();
        expect((screen.getByRole("button", { name: /save changes/i }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("checks the form first and sends nothing when it is not valid", async () => {
        render(<StitchInventory />);
        openEdit("Edge Control");
        fireEvent.change(field(/price/i), { target: { value: "" } });
        fireEvent.change(field(/stock quantity/i), { target: { value: "" } });
        save();
        expect(await screen.findByText(/enter a price/i)).toBeTruthy();
        expect(screen.getByText(/enter a stock number/i)).toBeTruthy();
        expect(service.upsertProduct).not.toHaveBeenCalled();
    });
});

describe("add product", () => {
    it("adds a product with no picture, which used to fail on an undefined image", async () => {
        render(<StitchInventory />);
        fireEvent.click(screen.getByRole("button", { name: /^add product$/i }));
        fireEvent.change(field(/product name/i), { target: { value: "Silk Bonnet" } });
        fireEvent.change(field(/category/i), { target: { value: "Accessories" } });
        fireEvent.change(field(/price/i), { target: { value: "12.5" } });
        fireEvent.click(screen.getAllByRole("button", { name: /add product/i }).at(-1) as HTMLElement);
        await waitFor(() => expect(service.upsertProduct).toHaveBeenCalledTimes(1));
        const sent = service.upsertProduct.mock.calls[0][0] as Record<string, unknown>;
        expect(sent).toMatchObject({
            name: "Silk Bonnet",
            category: "Accessories",
            priceCents: 1250,
            stock: 10,
            currency: "USD",
            images: [],
            isActive: true,
        });
        expect(String(sent.id)).toMatch(/^prod_/);
        expect(Object.values(sent).includes(undefined)).toBe(false);
    });
});

describe("delete", () => {
    it("shows a message when the delete fails", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(true);
        service.deleteProduct.mockRejectedValue(new Error("Missing or insufficient permissions."));
        render(<StitchInventory />);
        fireEvent.click(within(card("Edge Control")).getAllByRole("button").at(-1) as HTMLElement);
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toMatch(/could not delete/i);
    });
});

describe("category", () => {
    const optionTexts = () => Array.from((field(/category/i) as unknown as HTMLSelectElement).options).map((o) => o.text);

    it("is a pick from the storefront's fixed list, not free text", () => {
        render(<StitchInventory />);
        openEdit("Organic Sun-Kissed Body Glimmer Oil");
        expect(field(/category/i).tagName).toBe("SELECT");
        expect(optionTexts()).toEqual([
            "Choose a category", "Hair Bundles", "Braiding Hair", "Wigs", "Gels & Edge Control", "Hair Care", "Accessories", "Beauty",
        ]);
        expect(field(/category/i).value).toBe("Beauty");
    });

    it("saves the category the owner picks", async () => {
        render(<StitchInventory />);
        openEdit("Edge Control");
        fireEvent.change(field(/category/i), { target: { value: "Hair Care" } });
        save();
        await waitFor(() => expect(service.upsertProduct).toHaveBeenCalled());
        expect(service.upsertProduct.mock.calls[0][0]).toMatchObject({ category: "Hair Care" });
    });

    it("shows an older category that is not in the list, so editing does not change it by accident", async () => {
        service.products = [{ ...edge, category: "Misc" }];
        render(<StitchInventory />);
        openEdit("Edge Control");
        expect(optionTexts()).toContain("Misc (not in the list)");
        expect(field(/category/i).value).toBe("Misc");
        save();
        await waitFor(() => expect(service.upsertProduct).toHaveBeenCalled());
        expect(service.upsertProduct.mock.calls[0][0]).toMatchObject({ category: "Misc" });
    });

    it("must be chosen before a new product is added", async () => {
        render(<StitchInventory />);
        fireEvent.click(screen.getByRole("button", { name: /^add product$/i }));
        fireEvent.change(field(/product name/i), { target: { value: "Silk Bonnet" } });
        fireEvent.change(field(/price/i), { target: { value: "12.5" } });
        fireEvent.click(screen.getAllByRole("button", { name: /add product/i }).at(-1) as HTMLElement);
        expect(await screen.findByText(/choose a category/i, { selector: "p" })).toBeTruthy();
        expect(service.upsertProduct).not.toHaveBeenCalled();
    });
});
