import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/src/lib/auth/redirect";

describe("safeRedirectPath", () => {
    it("keeps a page on this site", () => {
        expect(safeRedirectPath("/client/dashboard")).toBe("/client/dashboard");
        expect(safeRedirectPath("/book?step=2")).toBe("/book?step=2");
    });

    it.each([null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/..//evil.example", "javascript:alert(1)", "client"])(
        "refuses %j",
        (value) => {
            expect(safeRedirectPath(value)).toBeNull();
        },
    );
});
