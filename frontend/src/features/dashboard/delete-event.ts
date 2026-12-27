"use server";

import { revalidatePath } from "next/cache";

import { ROUTES } from "@/lib/utils/api/endpoints";
import { toApiError } from "@/lib/utils/api/errors";
import { ActionResult, serverPost } from "@/lib/utils/api/server";

export async function deleteEvent(eventCode: string): Promise<ActionResult> {
  try {
    await serverPost(
      ROUTES.event.delete,
      { event_code: eventCode },
      { cache: "no-store" },
    );
    revalidatePath(`/dashboard`);
    return { success: true };
  } catch (e) {
    const error = toApiError(e);
    return { success: false, error: error.formattedMessage };
  }
}
