import DeleteAccountDialog from "@/features/account/setting-dialogs/delete-account";
import SettingsPanel from "@/features/account/settings/panel";

export default function Page() {
  return (
    <SettingsPanel
      title="Account Deletion"
      subtitle="Deleting your account is permanent and cannot be undone."
      dangerStyle
    >
      <p className="text-sm font-bold">
        All your events and availabilities will be deleted.
      </p>

      <DeleteAccountDialog />
    </SettingsPanel>
  );
}
