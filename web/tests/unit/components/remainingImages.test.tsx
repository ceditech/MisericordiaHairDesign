// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ReviewSummary } from "@/components/book/ReviewSummary";
import { DetailsStep } from "@/components/book/steps/DetailsStep";
import { EMPTY_BOOKING_FORM } from "@/src/lib/bookings/useBookingDraft";

afterEach(cleanup);

const PHOTO = "data:image/jpeg;base64,AAAA";

describe("photo previews (not uploaded yet)", () => {
    const expectAsIs = (img: HTMLImageElement) => {
        expect(img.getAttribute("src")).toBe(PHOTO);
        expect(img.getAttribute("srcset")).toBeNull();
        expect(img.getAttribute("loading")).toBe("eager");
        expect(img.className).not.toContain("app-image-pending");
    };

    it("the review step shows the photo exactly as chosen, at once", () => {
        render(<ReviewSummary date="" time="" name="" email="" phone="" photoPreview={PHOTO} />);
        expectAsIs(screen.getByAltText("Style inspiration") as HTMLImageElement);
    });

    it("the details step shows the photo exactly as chosen, at once", () => {
        render(<DetailsStep bookingData={{ ...EMPTY_BOOKING_FORM, photoPreview: PHOTO }} update={() => {}} isSignedIn photoError={null} onPhotoUpload={() => {}} onRemovePhoto={() => {}} />);
        expectAsIs(screen.getByAltText("Inspiration Preview") as HTMLImageElement);
    });
});

describe("pages and components", () => {
    const root = resolve(__dirname, "../../..");
    const files = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
            const full = join(dir, name);
            if (statSync(full).isDirectory()) return files(full);
            return name.endsWith(".tsx") ? [full] : [];
        });

    it("use AppImage (or next/image), never a raw <img> tag", () => {
        const offenders = ["app", "components", "src"].flatMap((dir) =>
            files(join(root, dir)).filter((file) => /<img[\s/>]/.test(readFileSync(file, "utf8"))).map((file) => relative(root, file))
        );
        // Email HTML is built in .ts files and is not covered by this rule.
        expect(offenders).toEqual([]);
    });
});
