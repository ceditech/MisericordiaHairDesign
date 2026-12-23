// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

// Every dashboard upload goes through uploadFile, so this is where the photo must be shrunk.
const mocks = vi.hoisted(() => ({ uploadBytes: vi.fn(async () => ({ ref: "saved" })), shrinkImage: vi.fn() }));

vi.mock("firebase/firestore", () => ({}));
vi.mock("firebase/storage", () => ({
    ref: (_storage: unknown, path: string) => ({ path }),
    uploadBytes: mocks.uploadBytes,
    getDownloadURL: async () => "https://storage.test/file",
}));
vi.mock("@/src/lib/firebase/client", () => ({ getDb: () => ({}), getStorageInstance: () => ({}) }));
vi.mock("@/src/lib/images/shrinkImage", () => ({ shrinkImage: mocks.shrinkImage }));

import { uploadFile } from "@/src/lib/firebase/owner/content";

describe("uploadFile", () => {
    it("uploads the shrunk copy, not the chosen file", async () => {
        const chosen = new File(["a large photo"], "big.jpg", { type: "image/jpeg" });
        const smaller = new File(["small"], "big.webp", { type: "image/webp" });
        mocks.shrinkImage.mockResolvedValue(smaller);

        await expect(uploadFile(chosen, "products/p1_1")).resolves.toBe("https://storage.test/file");
        expect(mocks.shrinkImage).toHaveBeenCalledWith(chosen);
        expect(mocks.uploadBytes).toHaveBeenCalledWith({ path: "products/p1_1" }, smaller);
    });
});
