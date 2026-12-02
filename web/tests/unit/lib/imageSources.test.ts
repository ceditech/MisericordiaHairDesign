import { describe, expect, it } from "vitest";
import { canOptimizeImage, normalizeImageSrc, remoteImagePatterns } from "@/src/lib/images/imageSources";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const own = "misericordiahairdesign.firebasestorage.app";
const retired = "dedesbraids-site.firebasestorage.app";

describe("canOptimizeImage", () => {
    it.each([
        `https://firebasestorage.googleapis.com/v0/b/${own}/o/styles%2Fa.jpg?alt=media&token=abc`,
        `https://storage.googleapis.com/${own}/styles/Boho.png`,
        `https://storage.googleapis.com/${own}/hero/x.png`,
        "/images/hero.jpg",
    ])("optimizes our own images: %s", (src) => {
        expect(canOptimizeImage(src)).toBe(true);
    });

    it.each([
        "https://images.unsplash.com/photo-1",
        "https://lh3.googleusercontent.com/a/x",
        "https://img1.wsimg.com/isteam/ip/x.jpg",
        // another project's bucket must not be resized through our server
        "https://firebasestorage.googleapis.com/v0/b/someone-else.appspot.com/o/x.jpg?alt=media",
        "https://storage.googleapis.com/someone-else/x.png",
        // the retired project's bucket is not ours any more
        `https://storage.googleapis.com/${retired}/styles/Boho.png`,
        `https://firebasestorage.googleapis.com/v0/b/${retired}/o/x.jpg?alt=media`,
        `https://storage.googleapis.com/${own}.evil.example/x.png`,
        `http://storage.googleapis.com/${own}/x.png`,
        `https://storage.googleapis.com.evil.example/${own}/x.png`,
        "data:image/jpeg;base64,AAAA",
        "blob:http://localhost/123",
        "/images/hero.jpg?v=2",
        "not a url",
        "",
    ])("leaves everything else as it is: %s", (src) => {
        expect(canOptimizeImage(src)).toBe(false);
    });
});

describe("normalizeImageSrc", () => {
    it.each([
        ["  /images/a.jpg ", "/images/a.jpg"],
        ["images/a.jpg", "/images/a.jpg"],
        ["//cdn.example.com/a.jpg", "https://cdn.example.com/a.jpg"],
        ["https://cdn.example.com/a.jpg", "https://cdn.example.com/a.jpg"],
        ["data:image/png;base64,AA", "data:image/png;base64,AA"],
        ["blob:http://localhost/1", "blob:http://localhost/1"],
    ])("%j -> %j", (input, expected) => {
        expect(normalizeImageSrc(input)).toBe(expected);
    });

    it.each([undefined, null, "", "   "])("returns an empty string for %j", (input) => {
        expect(normalizeImageSrc(input)).toBe("");
    });
});

describe("next.config images", () => {
    // Read as text, not imported: App Hosting replaces next.config.ts during its build, and importing it
    // breaks the build's type check (see nextConfigImports.test.ts).
    it("allows exactly the same remote images the component optimizes, by using the shared list", () => {
        const config = readFileSync(resolve(__dirname, "../../../next.config.ts"), "utf8");
        expect(config).toContain('import { remoteImagePatterns } from "./src/lib/images/imageSources"');
        expect(config).toMatch(/remotePatterns:\s*remoteImagePatterns\b/);
    });

    // Firebase App Hosting's build turns image resizing OFF (images.unoptimized = true) unless the config sets
    // `unoptimized` itself. Without this the resizer address returns 404 and pictures load at full size.
    it("turns image resizing on explicitly, so App Hosting does not switch it off", () => {
        const config = readFileSync(resolve(__dirname, "../../../next.config.ts"), "utf8");
        expect(config).toMatch(/images:\s*\{[^}]*\bunoptimized:\s*false\b/);
    });

    it("never allows a whole shared host", () => {
        for (const pattern of remoteImagePatterns) {
            expect(pattern.pathname).toMatch(/firebasestorage\.app\/\*\*$|appspot\.com\/\*\*$/);
            expect(pattern.protocol).toBe("https");
        }
    });
});
