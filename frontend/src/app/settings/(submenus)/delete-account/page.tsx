import DeleteAccountDialog from "@/features/account/setting-dialogs/delete-account";
import SettingsPanel from "@/features/account/settings/panel";

export default function Page() {
  return (
    <SettingsPanel title="Account Deletion" dangerStyle>
      <p className="text-sm opacity-80">
        Deleting your account{" "}
        <span className="font-bold underline">cannot</span> be undone.
      </p>
      <p className="text-sm opacity-80">
        All your events and availabilities will be permanently deleted.
      </p>

      <DeleteAccountDialog />
    </SettingsPanel>
  );
}
