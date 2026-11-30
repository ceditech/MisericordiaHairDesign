// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// Images at the top of a page must load at once and must not fade; images further down stay lazy.

vi.mock("@/src/lib/firebase/ownerService", () => ({
    subscribeToStyles: (cb: (d: unknown[]) => void) => {
        cb([
            { id: "a", name: "Style A", description: "d", image: "https://storage.googleapis.com/misericordiahairdesign.firebasestorage.app/styles/a.png" },
            { id: "b", name: "Style B", description: "d", image: "https://storage.googleapis.com/misericordiahairdesign.firebasestorage.app/styles/b.png" },
        ]);
        return () => {};
    },
}));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/components/ui", () => ({
    useToast: () => ({ showToast: vi.fn() }),
    Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
    Input: () => <input />,
    Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import HeroCarousel from "@/components/HeroCarousel";
import BlogPage from "@/app/blog/page";
import { BLOG_POSTS } from "@/data/blogPosts";

afterEach(cleanup);

describe("hero carousel images", () => {
    it("all load at once without fading, and the first one first", () => {
        const view = render(<HeroCarousel />);
        const images = Array.from(view.container.querySelectorAll("img"));
        expect(images.map((i) => i.alt)).toEqual(["Featured Style: Long Knotless", "Style A", "Style B"]);
        for (const image of images) {
            expect(image.getAttribute("loading")).toBe("eager");
            expect(image.className).not.toContain("app-image-pending");
        }
        expect(images.map((i) => i.getAttribute("fetchpriority"))).toEqual(["high", null, null]);
    });
});

describe("blog list images", () => {
    it("loads the featured picture at once and the cards lazily", () => {
        const view = render(<BlogPage />);
        const images = Array.from(view.container.querySelectorAll("img"));
        expect(images.length).toBeGreaterThan(1);
        expect(images.length).toBeLessThanOrEqual(BLOG_POSTS.length);
        expect(images[0].getAttribute("loading")).toBe("eager");
        for (const card of images.slice(1)) expect(card.getAttribute("loading")).toBe("lazy");
        expect(screen.getByAltText(images[0].alt)).toBeTruthy();
    });
});
