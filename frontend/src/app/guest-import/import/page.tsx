import { redirect } from "next/navigation";

import ClientPage from "@/app/guest-import/import/page-client";
import ErrorPage from "@/components/error-page";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { toPageError } from "@/lib/utils/api/page-error";
import { safeServerGet } from "@/lib/utils/api/server";

export default async function Page() {
  const result = await safeServerGet(ROUTES.guestImport.getData);
  if (result.error) {
    return <ErrorPage {...toPageError(result.error)} />;
  }
  const guestData = result.data;

  if (
    guestData.created_events.length === 0 &&
    guestData.participated_events.length === 0
  ) {
    redirect("/settings/guest-import");
  }

  return <ClientPage guestData={guestData} />;
}
