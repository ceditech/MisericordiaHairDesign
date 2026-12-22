import { describe, expect, it } from "vitest";
import { withShopPictures } from "@/src/lib/shop/productPicture";

/**
 * The shop reads `images[0]`; a picture uploaded from the dashboard before #96 was saved only in `imageUrl`,
 * so the shop kept showing the old link. `imageUrl`, when set, is the product's main picture.
 */
describe("withShopPictures", () => {
    it("puts the uploaded picture first and drops the link it replaced", () => {
        expect(withShopPictures({ imageUrl: "new.jpg", images: ["old.jpg"] }).images).toEqual(["new.jpg"]);
    });

    it("keeps the other pictures, without repeating the main one", () => {
        expect(withShopPictures({ imageUrl: "new.jpg", images: ["old.jpg", "side.jpg", "new.jpg"] }).images)
            .toEqual(["new.jpg", "side.jpg"]);
    });

    it("changes nothing when both fields already agree", () => {
        expect(withShopPictures({ imageUrl: "a.jpg", images: ["a.jpg", "b.jpg"] }).images).toEqual(["a.jpg", "b.jpg"]);
    });

    it("leaves a product without an uploaded picture as it is", () => {
        expect(withShopPictures({ images: ["a.jpg", "b.jpg"] }).images).toEqual(["a.jpg", "b.jpg"]);
        expect(withShopPictures({ imageUrl: "", images: ["a.jpg"] }).images).toEqual(["a.jpg"]);
    });

    it("always gives a list, and keeps the other fields", () => {
        const bare = { name: "Wig", images: undefined as string[] | undefined };
        expect(withShopPictures(bare)).toEqual({ name: "Wig", images: [] });
        expect(withShopPictures({ imageUrl: "a.jpg" }).images).toEqual(["a.jpg"]);
    });
});
