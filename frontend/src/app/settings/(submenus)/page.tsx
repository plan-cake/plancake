"use client";

import ChangeNicknameDialog from "@/features/account/setting-dialogs/change-nickname";
import { useSettingsAccount } from "@/features/account/settings/context";
import SettingsPanel from "@/features/account/settings/panel";

export default function Page() {
  const accountDetails = useSettingsAccount();

  return (
    <SettingsPanel title="Profile" stretchItems>
      <DetailsField name="Email" value={accountDetails?.email} />

      <DetailsField
        name="Nickname"
        value={accountDetails?.defaultName}
        description="This name will be autofilled when filling out availability."
      >
        <ChangeNicknameDialog />
      </DetailsField>
    </SettingsPanel>
  );
}

function DetailsField({
  name,
  value,
  description,
  children,
}: {
  name: string;
  value: string | null;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex justify-between">
        <div>
          <h3 className="font-bold">{name}</h3>
          {value ? value : <div className="italic opacity-50">None</div>}
        </div>
        {children}
      </div>
      {description && <p className="text-sm opacity-75">{description}</p>}
    </div>
  );
}
