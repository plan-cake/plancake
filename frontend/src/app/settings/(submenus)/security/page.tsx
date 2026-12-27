import ErrorPage from "@/components/error-page";
import ChangePasswordDialog from "@/features/account/setting-dialogs/change-password/main-dialog";
import SessionManager from "@/features/account/settings/security/components/session-manager";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { toPageError } from "@/lib/utils/api/page-error";
import { safeServerGet } from "@/lib/utils/api/server";

export default async function Page() {
  const result = await safeServerGet(ROUTES.account.getActiveSessions);
  if (result.error) {
    return <ErrorPage {...toPageError(result.error)} />;
  }
  const activeSessions = result.data;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-panel flex flex-col gap-4 rounded-3xl border-none p-6 md:p-8">
        <div>
          <h2 className="text-lg font-bold">Password</h2>
          <p className="mt-1 text-sm leading-tight opacity-75">
            Update your password to keep your account secure.
          </p>
        </div>

        <div className="mt-2">
          <ChangePasswordDialog />
        </div>
      </div>

      <SessionManager sessions={activeSessions} />
    </div>
  );
}
