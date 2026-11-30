/**
 * Which images the Next.js optimizer may resize. next.config.ts and <AppImage> both read this file.
 *
 * Only our own files qualify: local files and our Firebase Storage buckets. Allowing a whole shared host would let
 * anyone use our server to resize arbitrary images. Everything else still displays, just as it is (unoptimized).
 *
 * Keep imports out of this file: next.config.ts loads it before path aliases exist.
 */

const BUCKETS = Array.from(
    new Set(
        [
            process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
            // The project's bucket (apphosting.yaml) and the one the built-in style list points at.
            "dedesbraids-site.firebasestorage.app",
            "misericordiahairdesign.firebasestorage.app",
        ].filter((b): b is string => !!b)
    )
);

export const remoteImagePatterns: Array<{ protocol: "https"; hostname: string; pathname: string }> = BUCKETS.flatMap((bucket) => [
    // Download URLs returned by the Firebase client SDK.
    { protocol: "https" as const, hostname: "firebasestorage.googleapis.com", pathname: `/v0/b/${bucket}/**` },
    // Public object URLs.
    { protocol: "https" as const, hostname: "storage.googleapis.com", pathname: `/${bucket}/**` },
]);

/** A source `next/image` accepts: trimmed, with a leading slash for local paths and a scheme for "//host" links. */
export function normalizeImageSrc(src: string | null | undefined): string {
    const value = (src ?? "").trim();
    if (!value) return "";
    if (value.startsWith("//")) return `https:${value}`;
    if (value.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
    return `/${value}`;
}

export function canOptimizeImage(src: string): boolean {
    // Local files (Next only optimizes local paths without a query string by default).
    if (src.startsWith("/")) return !src.startsWith("//") && !src.includes("?");

    let url: URL;
    try {
        url = new URL(src);
    } catch {
        return false;
    }
    return remoteImagePatterns.some(
        (p) => url.protocol === `${p.protocol}:` && url.host === p.hostname && url.pathname.startsWith(p.pathname.replace("**", ""))
    );
}
