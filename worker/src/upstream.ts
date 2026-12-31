// A stuck upstream shouldn't hold up the whole feed.
export const upstreamTimeout = () => AbortSignal.timeout(8_000);

// A failed source only empties its part of the feed, so the log is where to find out why.
export const logFailure = (part: string, reason: unknown) =>
  console.error(`Live feed: ${part} failed: ${reason}`);

// Cloudflare's cache for this data center; tests run without one.
export const edgeCache = () =>
  typeof caches === "undefined"
    ? null
    : (caches as unknown as { default: Cache }).default;
