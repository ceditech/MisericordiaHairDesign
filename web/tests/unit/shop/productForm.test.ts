import { describe, expect, it } from "vitest";
import { PRODUCT_CATEGORIES, STORE_PRODUCTS } from "@/src/data/products";
import {
    canonicalCategory,
    isAvailable,
    isLowStock,
    productImage,
    productPrice,
    productToForm,
    stockStatusFor,
    stockText,
    toNewProductWrite,
    toProductWrite,
    validateProductForm,
    type ProductDoc,
} from "@/src/lib/shop/productForm";

// The shape of the five live products that have no stock number: storefront fields only.
const storefrontOnly: ProductDoc = {
    id: "organic-body-glimmer-oil",
    name: "Organic Sun-Kissed Body Glimmer Oil",
    category: "beauty",
    shortDescription: "Get that effortless golden glow.",
    fullDescription: "A longer description.",
    priceCents: 2800,
    images: ["https://img.example/oil.jpg"],
    stockStatus: "in_stock",
};

// A product the dashboard has saved before: legacy fields as well.
const legacy: ProductDoc = {
    id: "dedes-edge",
    name: "Edge Control",
    description: "Old text",
    shortDescription: "Storefront text",
    price: 15,
    priceCents: 1500,
    stock: 743,
    stockStatus: "in_stock",
    imageUrl: "https://img.example/edge.jpg",
    images: ["https://img.example/edge.jpg", "https://img.example/edge-2.jpg"],
};

describe("productToForm", () => {
    it("fills the form from the fields the storefront reads", () => {
        expect(productToForm(storefrontOnly)).toEqual({
            name: "Organic Sun-Kissed Body Glimmer Oil",
            description: "Get that effortless golden glow.",
            category: "Beauty",
            price: "28",
            stock: "",
        });
    });

    it("prefers the storefront description and priceCents, and keeps a stock number", () => {
        const form = productToForm(legacy);
        expect(form.description).toBe("Storefront text");
        expect(form.price).toBe("15");
        expect(form.stock).toBe("743");
    });

    it("falls back to the legacy description and price, and keeps a stock of zero", () => {
        const form = productToForm({ id: "x", description: "Only legacy", price: 9.5, stock: 0 });
        expect(form).toMatchObject({ description: "Only legacy", price: "9.5", stock: "0" });
    });

    it("leaves every field blank for an empty document", () => {
        expect(productToForm({ id: "x" })).toEqual({ name: "", description: "", category: "", price: "", stock: "" });
    });
});

describe("productImage", () => {
    it("uses imageUrl, then the first of images, then nothing", () => {
        expect(productImage(legacy)).toBe("https://img.example/edge.jpg");
        expect(productImage(storefrontOnly)).toBe("https://img.example/oil.jpg");
        expect(productImage({ id: "x" })).toBeUndefined();
    });
});

describe("stockStatusFor", () => {
    it("follows the dashboard's own rule: 0 is out, under 5 is low", () => {
        expect(stockStatusFor(0)).toBe("out_of_stock");
        expect(stockStatusFor(4)).toBe("low_stock");
        expect(stockStatusFor(5)).toBe("in_stock");
        expect(stockStatusFor(743)).toBe("in_stock");
    });
});

describe("validateProductForm", () => {
    const ok = { name: "Oil", description: "", category: "Beauty", price: "28", stock: "" };

    it("accepts a valid form, with stock left blank for an untracked product", () => {
        expect(validateProductForm(ok, storefrontOnly)).toEqual({});
    });

    it("requires a name and a price of zero or more", () => {
        expect(validateProductForm({ ...ok, name: "  " }, storefrontOnly).name).toBeTruthy();
        expect(validateProductForm({ ...ok, price: "" }, storefrontOnly).price).toBeTruthy();
        expect(validateProductForm({ ...ok, price: "-1" }, storefrontOnly).price).toBeTruthy();
        expect(validateProductForm({ ...ok, price: "abc" }, storefrontOnly).price).toBeTruthy();
    });

    it("requires a whole stock number of zero or more when one is given", () => {
        expect(validateProductForm({ ...ok, stock: "2.5" }, storefrontOnly).stock).toBeTruthy();
        expect(validateProductForm({ ...ok, stock: "-3" }, storefrontOnly).stock).toBeTruthy();
        expect(validateProductForm({ ...ok, stock: "0" }, storefrontOnly)).toEqual({});
    });

    it("does not let a product that tracks stock be switched to blank by accident", () => {
        expect(validateProductForm({ ...ok, stock: "" }, legacy).stock).toBeTruthy();
    });
});

describe("toProductWrite", () => {
    const form = { name: "Oil", description: "New text", category: "Beauty", price: "30", stock: "20" };

    it("writes the storefront fields, the price in cents and a matching stock status", () => {
        const write = toProductWrite(storefrontOnly, form);
        expect(write).toMatchObject({
            id: "organic-body-glimmer-oil",
            name: "Oil",
            category: "Beauty",
            shortDescription: "New text",
            priceCents: 3000,
            stock: 20,
            stockStatus: "in_stock",
        });
    });

    it("never sends undefined, which Firestore rejects", () => {
        const write = toProductWrite(storefrontOnly, { ...form, stock: "" });
        expect((Object.values(write) as unknown[]).includes(undefined)).toBe(false);
        expect("imageUrl" in write).toBe(false);
        expect("stock" in write).toBe(false);
        expect("stockStatus" in write).toBe(false);
    });

    it("leaves stock and its status alone when the product does not track stock", () => {
        const write = toProductWrite(storefrontOnly, { ...form, stock: "" });
        expect(write.stock).toBeUndefined();
        expect(write.stockStatus).toBeUndefined();
    });

    it("keeps the legacy description and price in step only where the product already has them", () => {
        const withLegacy = toProductWrite(legacy, form);
        expect(withLegacy.description).toBe("New text");
        expect(withLegacy.price).toBe(30);
        const without = toProductWrite(storefrontOnly, form);
        expect("description" in without).toBe(false);
        expect("price" in without).toBe(false);
    });

    it("does not touch fields the form does not own", () => {
        const write = toProductWrite({ ...legacy, rating: 5, tags: ["a"], variants: [] } as ProductDoc, form);
        for (const key of ["rating", "tags", "variants", "fullDescription", "createdAt", "currency", "featured"]) {
            expect(key in write).toBe(false);
        }
    });

    it("puts a newly uploaded image first and keeps the others, in both image fields", () => {
        const write = toProductWrite(legacy, form, "https://img.example/new.jpg");
        expect(write.imageUrl).toBe("https://img.example/new.jpg");
        expect(write.images).toEqual(["https://img.example/new.jpg", "https://img.example/edge-2.jpg"]);
    });

    it("writes images for a product that had none", () => {
        const write = toProductWrite({ id: "x", name: "N" }, form, "https://img.example/new.jpg");
        expect(write.images).toEqual(["https://img.example/new.jpg"]);
    });

    it("rounds the price to whole cents without floating-point drift", () => {
        expect(toProductWrite(storefrontOnly, { ...form, price: "19.99" }).priceCents).toBe(1999);
        expect(toProductWrite(storefrontOnly, { ...form, price: "0.1" }).priceCents).toBe(10);
    });
});

describe("toNewProductWrite", () => {
    const form = { name: "Serum", description: "Smooth", category: "Hair Care", price: "12.5", stock: "10" };

    it("carries what the storefront expects of every product, with no undefined values", () => {
        const write = toNewProductWrite("prod_1", form);
        expect(write).toMatchObject({
            id: "prod_1",
            name: "Serum",
            shortDescription: "Smooth",
            fullDescription: "Smooth",
            priceCents: 1250,
            currency: "USD",
            tags: [],
            images: [],
            stock: 10,
            stockStatus: "in_stock",
            isActive: true,
        });
        expect((Object.values(write) as unknown[]).includes(undefined)).toBe(false);
    });

    it("puts the uploaded picture in both image fields", () => {
        const write = toNewProductWrite("prod_1", form, "https://img.example/a.jpg");
        expect(write.imageUrl).toBe("https://img.example/a.jpg");
        expect(write.images).toEqual(["https://img.example/a.jpg"]);
    });
});

describe("what the inventory cards show", () => {
    it("prices from priceCents first, then the older price, then 0", () => {
        expect(productPrice(storefrontOnly)).toBe(28);
        expect(productPrice({ id: "x", price: 9.5 })).toBe(9.5);
        expect(productPrice({ id: "x", priceCents: 1500, price: 99 })).toBe(15);
        expect(productPrice({ id: "x" })).toBe(0);
    });

    it("says Not tracked instead of 0 when there is no stock number", () => {
        expect(stockText(storefrontOnly)).toBe("Not tracked");
        expect(stockText({ id: "x", stock: 0 })).toBe("0 in stock");
        expect(stockText(legacy)).toBe("743 in stock");
    });

    it("flags Low only for a number under 5, or a low status on an untracked product", () => {
        expect(isLowStock({ id: "x", stock: 4 })).toBe(true);
        expect(isLowStock({ id: "x", stock: 5 })).toBe(false);
        expect(isLowStock({ id: "x", stock: 88, stockStatus: "low_stock" })).toBe(false);
        expect(isLowStock(storefrontOnly)).toBe(false);
        expect(isLowStock({ id: "x", stockStatus: "low_stock" })).toBe(true);
    });

    it("counts an untracked product as available unless it is marked out of stock", () => {
        expect(isAvailable(storefrontOnly)).toBe(true);
        expect(isAvailable({ id: "x", stockStatus: "out_of_stock" })).toBe(false);
        expect(isAvailable({ id: "x", stock: 0 })).toBe(false);
        expect(isAvailable({ id: "x", stock: 3 })).toBe(true);
    });
});

describe("categories", () => {
    it("are the fixed list the storefront uses, and every seeded product is in it", () => {
        expect(PRODUCT_CATEGORIES).toEqual([
            "Hair Bundles", "Braiding Hair", "Wigs", "Gels & Edge Control", "Hair Care", "Accessories", "Beauty",
        ]);
        for (const p of STORE_PRODUCTS) expect(PRODUCT_CATEGORIES).toContain(p.category);
    });

    it("canonicalCategory fixes case and spacing, and leaves an unknown value as it is", () => {
        expect(canonicalCategory("  hair   care ")).toBe("Hair Care");
        expect(canonicalCategory("GELS & EDGE CONTROL")).toBe("Gels & Edge Control");
        expect(canonicalCategory("Misc")).toBe("Misc");
        expect(canonicalCategory(undefined)).toBe("");
    });

    it("the form opens with the canonical spelling of a stored category", () => {
        expect(productToForm({ id: "x", category: "hair care" }).category).toBe("Hair Care");
        expect(productToForm({ id: "x", category: "Misc" }).category).toBe("Misc");
    });

    it("a save needs a category from the list", () => {
        const base = { name: "Oil", description: "", category: "", price: "28", stock: "" };
        expect(validateProductForm(base, storefrontOnly).category).toBeTruthy();
        expect(validateProductForm({ ...base, category: "Gloves" }, storefrontOnly).category).toBeTruthy();
        expect(validateProductForm({ ...base, category: "Wigs" }, storefrontOnly)).toEqual({});
    });

    it("lets a product keep an older category that is not in the list, until the owner changes it", () => {
        const base = { name: "Oil", description: "", category: "Misc", price: "28", stock: "" };
        expect(validateProductForm(base, { ...storefrontOnly, category: "Misc" })).toEqual({});
        expect(validateProductForm(base, { ...storefrontOnly, category: "Wigs" }).category).toBeTruthy();
    });

    it("saves the category in its canonical spelling", () => {
        const write = toProductWrite(storefrontOnly, { name: "Oil", description: "", category: "hair care", price: "28", stock: "" });
        expect(write.category).toBe("Hair Care");
    });
});
