import { describe, expect, it, vi } from "vitest";
import { fitWithin, shrinkImage, MAX_IMAGE_SIDE, type ImageCodec } from "@/src/lib/images/shrinkImage";

// Owner photos are shrunk before upload. The browser's decoding and encoding are replaced here (tests have no
// canvas); what is pinned is which size and format are asked for, and when the original is uploaded instead.

const photo = (type: string, bytes = 1000, name = "photo.jpg") => new File([new Uint8Array(bytes)], name, { type });

/** A browser stand-in. `supports` lists the formats it can write; asking for another gives PNG, as canvas does. */
function codec({ width = 4000, height = 3000, supports = ["image/webp", "image/jpeg", "image/png"], bytes = 100 } = {}) {
    const close = vi.fn();
    const decode = vi.fn(async () => ({ width, height, image: {}, close }));
    const encode = vi.fn(async (_image: unknown, _w: number, _h: number, type: string) =>
        new Blob([new Uint8Array(bytes)], { type: supports.includes(type) ? type : "image/png" }));
    return { decode, encode, close } satisfies ImageCodec & { close: unknown };
}

describe("fitWithin", () => {
    it("limits the long side and keeps the shape", () => {
        expect(MAX_IMAGE_SIDE).toBe(2000);
        expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
        expect(fitWithin(3000, 4000)).toEqual({ width: 1500, height: 2000 });
    });

    it("never enlarges, and never rounds a side to nothing", () => {
        expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
        expect(fitWithin(10000, 1)).toEqual({ width: 2000, height: 1 });
    });
});

describe("shrinkImage", () => {
    it("resizes a large photo and saves it as WebP, with a matching name", async () => {
        const browser = codec();
        const out = await shrinkImage(photo("image/jpeg", 1000, "IMG.0042.JPG"), browser);

        expect(browser.encode).toHaveBeenCalledWith({}, 2000, 1500, "image/webp");
        expect(out.type).toBe("image/webp");
        expect(out.name).toBe("IMG.0042.webp");
        expect(out.size).toBe(100);
        expect(browser.close).toHaveBeenCalled();
    });

    it.each([
        ["image/jpeg", "image/jpeg", "a.jpg"],
        ["image/png", "image/png", "a.png"],
    ])("keeps a %s as %s when the browser cannot write WebP", async (type, expected, name) => {
        const out = await shrinkImage(photo(type, 1000, "a.x"), codec({ supports: ["image/jpeg", "image/png"] }));
        expect(out.type).toBe(expected);
        expect(out.name).toBe(name);
    });

    it("uploads the original when the result is not smaller", async () => {
        const original = photo("image/jpeg", 100);
        await expect(shrinkImage(original, codec({ bytes: 100 }))).resolves.toBe(original);
    });

    it.each(["image/gif", "image/svg+xml", "image/heic", "application/pdf", ""])("leaves %s files alone", async (type) => {
        const browser = codec();
        const original = photo(type);
        await expect(shrinkImage(original, browser)).resolves.toBe(original);
        expect(browser.decode).not.toHaveBeenCalled();
    });

    it("uploads the original when the browser cannot read or write the picture", async () => {
        const original = photo("image/jpeg");
        const unreadable = { ...codec(), decode: vi.fn().mockRejectedValue(new Error("bad file")) };
        const unwritable = { ...codec(), encode: vi.fn().mockResolvedValue(null) };

        await expect(shrinkImage(original, unreadable)).resolves.toBe(original);
        await expect(shrinkImage(original, unwritable)).resolves.toBe(original);
    });

    it("uploads the original where there is no browser to resize with", async () => {
        const original = photo("image/jpeg");
        await expect(shrinkImage(original)).resolves.toBe(original);
    });
});
