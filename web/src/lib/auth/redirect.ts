const BASE = "https://site.invalid";

/** The page on this site to return to after signing in, or null for anything that would leave it. */
export function safeRedirectPath(value: string | null | undefined): string | null {
    if (!value || !value.startsWith("/")) return null;
    const url = new URL(value, BASE);
    if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}${url.hash}`;
}
