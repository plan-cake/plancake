import { redirect } from "next/navigation";

import ClientPage from "@/app/guest-import/login/page-client";
import ErrorPage from "@/components/error-page";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { toPageError } from "@/lib/utils/api/page-error";
import { safeServerGet } from "@/lib/utils/api/server";

export default async function Page() {
  const result = await safeServerGet(ROUTES.guestImport.getSummary);
  if (result.error) {
    return <ErrorPage {...toPageError(result.error)} />;
  }
  const guestSummary = result.data;
  const events = guestSummary.created_events;
  const availabilities = guestSummary.participated_events;

  if (events === 0 && availabilities === 0) {
    redirect("/dashboard");
  }

  return <ClientPage guestSummary={guestSummary} />;
}
