/**
 * Shrinks a photo in the browser before it is uploaded: the long side is limited to MAX_IMAGE_SIDE and the picture
 * is saved again (WebP where the browser can write it), which also drops camera details such as the location.
 *
 * It never blocks an upload: a file it does not handle, cannot read, or cannot make smaller is returned as it is.
 */

export const MAX_IMAGE_SIDE = 2000;
const QUALITY = 0.85;

/** Formats a canvas can safely redraw. GIFs (animation) and SVGs (drawings) are left alone. */
const RESIZABLE = new Set(["image/jpeg", "image/png", "image/webp"]);

/** What the browser does for us. Replaced in tests, which have no canvas. */
export interface ImageCodec {
    decode(file: File): Promise<{ width: number; height: number; image: unknown; close?: () => void }>;
    encode(image: unknown, width: number, height: number, type: string): Promise<Blob | null>;
}

const browserCodec: ImageCodec = {
    async decode(file) {
        // "from-image" keeps phone photos the right way up.
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        return { width: bitmap.width, height: bitmap.height, image: bitmap, close: () => bitmap.close() };
    },
    async encode(image, width, height, type) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.imageSmoothingQuality = "high";
        context.drawImage(image as ImageBitmap, 0, 0, width, height);
        return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
    },
};

/** The size that fits within MAX_IMAGE_SIDE, keeping the shape and never enlarging. */
export function fitWithin(width: number, height: number): { width: number; height: number } {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function shrinkImage(file: File, codec: ImageCodec = browserCodec): Promise<File> {
    if (!RESIZABLE.has(file.type)) return file;

    try {
        const decoded = await codec.decode(file);
        try {
            const { width, height } = fitWithin(decoded.width, decoded.height);
            let blob = await codec.encode(decoded.image, width, height, "image/webp");
            // A browser that cannot write WebP hands back PNG instead: ask for the original's own family.
            if (blob && blob.type !== "image/webp") {
                blob = await codec.encode(decoded.image, width, height, file.type === "image/jpeg" ? "image/jpeg" : "image/png");
            }
            if (!blob || blob.size >= file.size) return file;

            const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1];
            const name = `${file.name.replace(/\.[^.]*$/, "")}.${extension}`;
            return new File([blob], name, { type: blob.type });
        } finally {
            decoded.close?.();
        }
    } catch (err) {
        console.warn("[Upload] Could not shrink the photo; uploading the original.", err);
        return file;
    }
}
