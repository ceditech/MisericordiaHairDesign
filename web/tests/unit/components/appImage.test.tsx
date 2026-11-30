// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppImage } from "@/components/ui/AppImage";

const own = "https://storage.googleapis.com/misericordiahairdesign.firebasestorage.app/styles/Boho.png";
const img = () => screen.getByAltText("Boho") as HTMLImageElement;

/** jsdom never downloads images; this sets what the browser would report before React attaches the element. */
const pretendComplete = (value: boolean) => vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(value);

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("AppImage loading", () => {
    it("lazy loads by default and loads eagerly when asked", () => {
        render(<AppImage src={own} alt="Boho" width={600} height={800} />);
        expect(img().getAttribute("loading")).toBe("lazy");
        cleanup();
        render(<AppImage src={own} alt="Boho" width={600} height={800} loading="eager" />);
        expect(img().getAttribute("loading")).toBe("eager");
    });

    it("resizes our own images through the Next optimizer", () => {
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        expect(img().getAttribute("src")).toContain("/_next/image?url=");
        expect(img().getAttribute("srcset")).toContain("640w");
        expect(img().getAttribute("sizes")).toBe("50vw");
    });

    it.each(["https://img1.wsimg.com/a.jpg", "data:image/png;base64,AA", "blob:http://localhost/1"])("shows %s exactly as given", (src) => {
        render(<AppImage src={src} alt="Boho" width={10} height={10} />);
        expect(img().getAttribute("src")).toBe(src);
        expect(img().getAttribute("srcset")).toBeNull();
    });

    it("keeps the caller's classes", () => {
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" className="object-cover group-hover:scale-110" />);
        expect(img().className).toContain("object-cover");
        expect(img().className).toContain("group-hover:scale-110");
    });
});

describe("AppImage fade-in", () => {
    it("hides an image that is still loading, then fades it in", () => {
        pretendComplete(false);
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        expect(img().className).toContain("app-image-pending");

        fireEvent.load(img());
        return vi.waitFor(() => {
            expect(img().className).not.toContain("app-image-pending");
            expect(img().className).toContain("app-image-fade");
        });
    });

    it("never hides an image the browser already has", () => {
        pretendComplete(true);
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        expect(img().className).not.toContain("app-image-pending");
    });

    it("never leaves a failed image invisible", () => {
        pretendComplete(false);
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        fireEvent.error(img());
        expect(img().className).not.toContain("app-image-pending");
    });

    it("does not fade images that load eagerly (top of the page)", () => {
        pretendComplete(false);
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" loading="eager" />);
        expect(img().className).not.toContain("app-image-pending");
        expect(img().className).not.toContain("app-image-fade");
    });

    it("is visible in the server-rendered page, before any script runs", async () => {
        const { renderToString } = await import("react-dom/server");
        const html = renderToString(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        expect(html).not.toContain("app-image-pending");
    });

    it("hides again while a changed source is loading", () => {
        const complete = pretendComplete(true);
        const view = render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        complete.mockReturnValue(false);
        view.rerender(<AppImage src={own.replace("Boho", "Other")} alt="Boho" fill sizes="50vw" />);
        expect(img().className).toContain("app-image-pending");
    });
});

describe("AppImage when resizing fails", () => {
    it("falls back to the original file, so a slow or failed resize never leaves a broken picture", () => {
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        expect(img().getAttribute("src")).toContain("/_next/image?url=");

        fireEvent.error(img());
        expect(img().getAttribute("src")).toBe(own);
        expect(img().getAttribute("srcset")).toBeNull();
    });

    it("tries the resized version again for a different image", () => {
        const view = render(<AppImage src={own} alt="Boho" fill sizes="50vw" />);
        fireEvent.error(img());
        view.rerender(<AppImage src={own.replace("Boho", "Other")} alt="Boho" fill sizes="50vw" />);
        expect(img().getAttribute("src")).toContain("/_next/image?url=");
    });

    it("tells the caller only when the original fails too", () => {
        const onError = vi.fn();
        render(<AppImage src={own} alt="Boho" fill sizes="50vw" onError={onError} />);
        fireEvent.error(img());
        expect(onError).not.toHaveBeenCalled();
        fireEvent.error(img());
        expect(onError).toHaveBeenCalledTimes(1);
        expect(img().className).not.toContain("app-image-pending");
    });
});

describe("AppImage without a source", () => {
    it("keeps the box and the description instead of crashing", () => {
        render(<AppImage src="" alt="Boho" fill sizes="50vw" className="object-cover" />);
        const box = screen.getByRole("img", { name: "Boho" });
        expect(box.tagName).toBe("SPAN");
        expect(box.className).toContain("object-cover");
        expect(box.className).toContain("absolute");
    });
});
