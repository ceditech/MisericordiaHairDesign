/**
 * The owner's product form, kept apart from the screen so it can be tested.
 *
 * Why this exists: the form used to read `price`, `description`, `imageUrl` and `stock`, while products
 * made by the seed or the catalog carry `priceCents`, `shortDescription` and `images`, and often no stock
 * number at all. The form opened blank for those, and saving sent `imageUrl: undefined`, which Firestore
 * rejects. Here the form reads the fields the storefront and the order server read, and a save sends
 * only fields that have a value.
 *
 * A product with no `stock` number is "not tracked" (unlimited). Leaving the stock box blank on such a
 * product keeps it that way; a product that tracks stock must keep a number.
 */
import { PRODUCT_CATEGORIES } from "@/src/data/products";
import type { ProductWrite } from "@/src/lib/firebase/owner/shop";

export type ProductDoc = {
    id: string;
    name?: string;
    category?: string;
    description?: string;
    shortDescription?: string;
    fullDescription?: string;
    price?: number;
    priceCents?: number;
    stock?: number;
    stockStatus?: string;
    imageUrl?: string;
    images?: string[];
    isActive?: boolean;
};

/** The form's values are text, as typed. */
export type ProductFormValues = {
    name: string;
    description: string;
    category: string;
    price: string;
    stock: string;
};

export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>;

const hasNumber = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

const inList = (category: string) => (PRODUCT_CATEGORIES as readonly string[]).includes(category);

/**
 * The list's own spelling of a category (case and spacing fixed), so "hair care" and "Hair Care" are one
 * filter on the storefront. A value that is not in the list is kept as it is.
 */
export function canonicalCategory(value: string | undefined): string {
    const text = (value ?? "").trim().replace(/\s+/g, " ");
    return PRODUCT_CATEGORIES.find((c) => c.toLowerCase() === text.toLowerCase()) ?? text;
}

export function productToForm(p: ProductDoc): ProductFormValues {
    const price = hasNumber(p.priceCents) ? Math.round(p.priceCents) / 100 : hasNumber(p.price) ? p.price : undefined;
    return {
        name: p.name ?? "",
        description: p.shortDescription ?? p.description ?? "",
        category: canonicalCategory(p.category),
        price: price === undefined ? "" : String(price),
        stock: hasNumber(p.stock) ? String(p.stock) : "",
    };
}

/** The picture the storefront shows: `imageUrl`, else the first of `images`. */
export function productImage(p: ProductDoc): string | undefined {
    return p.imageUrl || p.images?.[0] || undefined;
}

/** Same rule the dashboard uses for its "Low" badge: under 5 is low, 0 is out. */
export function stockStatusFor(stock: number): "in_stock" | "low_stock" | "out_of_stock" {
    if (stock <= 0) return "out_of_stock";
    return stock < 5 ? "low_stock" : "in_stock";
}

export function validateProductForm(form: ProductFormValues, current: ProductDoc): ProductFormErrors {
    const errors: ProductFormErrors = {};
    if (!form.name.trim()) errors.name = "Enter a product name.";

    const category = canonicalCategory(form.category);
    if (!category) errors.category = "Choose a category.";
    // An older category that is not in the list may stay until the owner changes it.
    else if (!inList(category) && category !== canonicalCategory(current.category)) errors.category = "Choose a category from the list.";

    const price = form.price.trim() === "" ? NaN : Number(form.price);
    if (!Number.isFinite(price) || price < 0) errors.price = "Enter a price of 0 or more.";

    const stockText = form.stock.trim();
    if (stockText === "") {
        if (hasNumber(current.stock)) errors.stock = "Enter a stock number (0 if there is none left).";
    } else {
        const stock = Number(stockText);
        if (!Number.isInteger(stock) || stock < 0) errors.stock = "Enter a whole number of 0 or more.";
    }
    return errors;
}

/**
 * What to save. Only fields that have a value are present, so nothing is sent as `undefined` and no
 * field the form does not own (rating, tags, variants, created date, ...) is touched.
 */
export function toProductWrite(current: ProductDoc, form: ProductFormValues, newImageUrl?: string): ProductWrite {
    const priceCents = Math.round(Number(form.price) * 100);
    const write: ProductWrite = {
        id: current.id,
        name: form.name.trim(),
        category: canonicalCategory(form.category),
        shortDescription: form.description,
        priceCents,
    };
    // Keep the older fields in step only where the product already has them, so nothing goes stale.
    if (current.description !== undefined) write.description = form.description;
    if (current.price !== undefined) write.price = priceCents / 100;

    if (form.stock.trim() !== "") {
        const stock = Number(form.stock);
        write.stock = stock;
        write.stockStatus = stockStatusFor(stock);
    }
    if (newImageUrl) {
        write.imageUrl = newImageUrl;
        write.images = [newImageUrl, ...(current.images ?? []).slice(1)];
    }
    return write;
}

/**
 * A new product. Besides the form fields it carries what the storefront expects of every product
 * (currency, both descriptions, tags, an images list), so it shows up there without errors.
 */
export function toNewProductWrite(id: string, form: ProductFormValues, imageUrl?: string): ProductWrite {
    const write = toProductWrite({ id }, form, imageUrl);
    return {
        ...write,
        currency: "USD",
        fullDescription: form.description,
        tags: [],
        images: imageUrl ? [imageUrl] : [],
        isActive: true,
    };
}

// --- What the inventory cards show -----------------------------------------------------------

/** The price in dollars, from `priceCents` (what the server charges), else the older `price`. */
export function productPrice(p: ProductDoc): number {
    if (hasNumber(p.priceCents)) return Math.round(p.priceCents) / 100;
    return hasNumber(p.price) ? p.price : 0;
}

/** True when the product carries a stock number. Without one it is not tracked (unlimited). */
export function tracksStock(p: ProductDoc): p is ProductDoc & { stock: number } {
    return hasNumber(p.stock);
}

export function stockText(p: ProductDoc): string {
    return tracksStock(p) ? `${p.stock} in stock` : "Not tracked";
}

/** "Low" only when there is a number under 5, or the status says so for a product with no number. */
export function isLowStock(p: ProductDoc): boolean {
    return tracksStock(p) ? p.stock < 5 : p.stockStatus === "low_stock";
}

/** Can be bought: has stock left, or is not tracked and not marked out of stock. */
export function isAvailable(p: ProductDoc): boolean {
    return tracksStock(p) ? p.stock > 0 : p.stockStatus !== "out_of_stock";
}
