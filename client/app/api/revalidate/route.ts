import { revalidateTag } from "next/cache";
import { checkRevalidateRequest } from "@/lib/revalidate-request";

/**
 * Called by the API after an admin save (server/src/middleware/revalidate-after-write.ts) with the
 * cache tags of lib/public-api.ts that changed. They expire at once, so the next visitor gets the new
 * content instead of one more old copy. Needs REVALIDATE_SECRET, the same value as the API's.
 */
const ERRORS = { 400: "bad_request", 401: "unauthorized", 503: "not_configured" } as const;
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const check = checkRevalidateRequest(request.headers.get("x-revalidate-secret"), process.env.REVALIDATE_SECRET, body);
  if (check.status !== 200) return Response.json({ error: ERRORS[check.status] }, { status: check.status, headers: NO_STORE });
  for (const tag of check.tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: check.tags }, { headers: NO_STORE });
}
