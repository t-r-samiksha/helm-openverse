/**
 * What visitors may do in the shared demo. Every change is refused unless it is
 * listed here, so a new route is off in the demo until someone decides otherwise.
 */

/** Points one demo round may spend on AI. A meeting costs 8, a question 1. */
export const DEMO_AI_POINTS = 200;

const ALLOWED: [method: string, path: RegExp, points: number][] = [
  ["POST", /^\/api\/pipeline$/, 8],
  ["POST", /^\/api\/transcribe$/, 8],
  ["POST", /^\/api\/meetings\/record$/, 8],
  ["POST", /^\/api\/risk-scan$/, 2],
  ["POST", /^\/api\/projects\/[^/]+\/brief$/, 2],
  ["POST", /^\/api\/challenge$/, 1],
  ["POST", /^\/api\/search$/, 1],
  ["POST", /^\/api\/review$/, 1],
  ["POST", /^\/api\/followup\/draft$/, 1],
  ["POST", /^\/api\/reports\/weekly\/generate$/, 1],
  ["POST", /^\/api\/followup\/resolve$/, 0],
  ["POST", /^\/api\/channels$/, 0],
  ["POST", /^\/api\/channels\/[^/]+\/messages$/, 0],
  ["POST", /^\/api\/dms\/[^/]+$/, 0],
  ["POST", /^\/api\/reminders$/, 0],
  ["POST", /^\/api\/rooms$/, 0],
  ["PATCH", /^\/api\/rooms\/[^/]+$/, 0],
  ["PATCH", /^\/api\/items\/[^/]+$/, 0],
  ["POST", /^\/api\/items\/[^/]+\/complete$/, 0],
];
/** These start AI work even when they are only read. */
const NEVER = /^\/api\/(evals|workflows)(\/|$)/;

/** The path a route really matches: "/api/%69tems/" is "/api/items". Null when it is malformed. */
export function cleanPath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname).replace(/\/{2,}/g, "/").replace(/(.)\/+$/, "$1");
  } catch {
    return null;
  }
}

/** AI points this request costs in the demo, or null when the demo does not allow it. */
export function demoCost(method: string, pathname: string): number | null {
  const path = cleanPath(pathname);
  if (!path || NEVER.test(path)) return null;
  if (method === "GET" || method === "HEAD") return 0;
  return ALLOWED.find(([m, p]) => m === method && p.test(path))?.[2] ?? null;
}
