import ChangePasswordDialog from "@/features/account/setting-dialogs/change-password/main-dialog";
import SettingsPanel from "@/features/account/settings/panel";
import SessionManager from "@/features/account/settings/security/components/session-manager";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { serverGet } from "@/lib/utils/api/server-fetch";

export default async function Page() {
  const activeSessions = await serverGet(ROUTES.account.getActiveSessions);

  return (
    <div className="flex flex-col gap-6">
      <SettingsPanel
        title="Password"
        subtitle="Update your password to keep your account secure."
      >
        <ChangePasswordDialog />
      </SettingsPanel>

      <SessionManager sessions={activeSessions} />
    </div>
  );
}
