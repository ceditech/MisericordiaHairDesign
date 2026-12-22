/**
 * The shop shows `images[0]`. A picture uploaded from the dashboard before #96 was saved only in `imageUrl`,
 * which left `images[0]` on the old link. `imageUrl`, when set, is the main picture: it goes first and replaces
 * the old first entry, the same rule the dashboard uses when it saves a new picture (`toProductWrite`).
 */
export function withShopPictures<T extends { images?: string[]; imageUrl?: string }>(product: T): T & { images: string[] } {
    const images = product.images ?? [];
    const main = product.imageUrl;
    if (!main) return { ...product, images };
    return { ...product, images: [main, ...images.slice(1).filter((image) => image !== main)] };
}
