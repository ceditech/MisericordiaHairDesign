"use client";

import Image, { type ImageProps } from "next/image";
import { useCallback, useState } from "react";
import { canOptimizeImage, normalizeImageSrc } from "@/src/lib/images/imageSources";

type AppImageProps = Omit<ImageProps, "src" | "alt" | "unoptimized"> & {
    /** Any image address, including ones stored by the owner. Empty values show an empty box. */
    src: string | null | undefined;
    alt: string;
};

/**
 * The app's image: `next/image` with lazy loading, resizing for our own files, and a short fade-in.
 *
 * - Give it `fill` (the parent must be positioned and sized) or `width` and `height`; add `sizes` so the browser
 *   downloads a file that matches the space.
 * - Use `loading="eager"` for images at the top of a page: they load at once and do not fade.
 * - The fade is an animation on opacity only (see globals.css), so it cannot move the layout or clash with hover
 *   transforms. It is off for visitors who prefer reduced motion.
 * - It only hides an image after checking in the browser that it has not arrived, so the server-rendered page,
 *   cached images and failed images are always visible.
 * - If resizing fails (for example a first-time resize of a large file times out), it loads the original file
 *   instead. `onError` is called only when the original fails too.
 */
export function AppImage({ src, alt, className = "", loading, onLoad, onError, ...rest }: AppImageProps) {
    const source = normalizeImageSrc(src);
    const fades = loading !== "eager";
    const [state, setState] = useState<{ source: string; phase: "idle" | "pending" | "loaded" }>({ source, phase: "idle" });
    const phase = state.source === source ? state.phase : "idle";

    // The source whose resize failed; a different source gets a fresh try.
    const [unresized, setUnresized] = useState("");
    const optimize = canOptimizeImage(source) && unresized !== source;

    const measure = useCallback(
        (node: HTMLImageElement | null) => {
            if (node && fades && !node.complete) setState({ source, phase: "pending" });
        },
        [source, fades, setState]
    );

    if (!source) {
        const box = rest.fill ? "absolute inset-0 " : "block ";
        return <span role="img" aria-label={alt} className={`${box}${className}`} />;
    }

    const effect = phase === "pending" ? "app-image-pending" : phase === "loaded" ? "app-image-fade" : "";

    return (
        <Image
            {...rest}
            ref={measure}
            src={source}
            alt={alt}
            loading={loading}
            unoptimized={!optimize}
            className={effect ? `${className} ${effect}` : className}
            onLoad={(event) => {
                setState((s) => (s.source === source && s.phase === "pending" ? { source, phase: "loaded" } : s));
                onLoad?.(event);
            }}
            onError={(event) => {
                setState({ source, phase: "idle" });
                if (optimize) setUnresized(source);
                else onError?.(event);
            }}
        />
    );
}
