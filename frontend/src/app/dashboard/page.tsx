import { Metadata } from "next";

import ClientPage from "@/app/dashboard/page-client";
import ErrorPage from "@/components/error-page";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { toPageError } from "@/lib/utils/api/page-error";
import { processDashboardData } from "@/lib/utils/api/processors/process-dashboard-data";
import { safeServerGet } from "@/lib/utils/api/server";
import { constructMetadata } from "@/lib/utils/construct-metadata";
import { getSession } from "@/lib/utils/get-session";

// Explicitly set this page to be dynamic so Next.js doesn't try to statically build it
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return constructMetadata("Dashboard", "View all your events on Plancake!");
}

export default async function Page() {
  const session = await getSession();
  const result = await safeServerGet(ROUTES.dashboard.get, undefined, {
    cache: "no-store",
  });
  if (result.error) {
    return <ErrorPage {...toPageError(result.error)} />;
  }
  const processedData = processDashboardData(result.data);
  return <ClientPage {...processedData} logged_in={session.isLoggedIn} />;
}
