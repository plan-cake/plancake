import { cache } from "react";

import { ROUTES } from "@/lib/utils/api/endpoints";
import { safeServerGet } from "@/lib/utils/api/server";

/**
 * The event's details, or the error if the request failed. Cached per request, so the
 * page and its metadata share one call.
 */
export const getCachedEventDetails = cache(async (eventCode: string) => {
  return await safeServerGet(
    ROUTES.event.getDetails,
    { event_code: eventCode },
    { cache: "no-store" },
  );
});
