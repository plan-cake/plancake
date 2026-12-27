"use server";

import { revalidatePath } from "next/cache";

import { ROUTES } from "@/lib/utils/api/endpoints";
import { toApiError } from "@/lib/utils/api/errors";
import { ActionResult, serverPost } from "@/lib/utils/api/server";

export async function removeSession(sessionId: string): Promise<ActionResult> {
  try {
    await serverPost(
      ROUTES.account.terminateSession,
      { session_id: sessionId },
      { cache: "no-store" },
    );
    revalidatePath("/settings/security");
    return { success: true };
  } catch (e) {
    const error = toApiError(e);
    return { success: false, error: error.formattedMessage };
  }
}
