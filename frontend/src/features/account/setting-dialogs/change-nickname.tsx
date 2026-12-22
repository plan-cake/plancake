import { useMemo, useState } from "react";

import { PencilIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import TextInputField from "@/components/text-input-field";
import { MAX_DEFAULT_NAME_LENGTH } from "@/features/account/constants";
import { useSettingsAccount } from "@/features/account/settings/context";
import EmptyButton from "@/features/button/components/empty";
import { FormDialog, useToast } from "@/features/system-feedback";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client-fetch";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse } from "@/lib/utils/api/fetch-wrapper";

export default function ChangeNicknameDialog() {
  const router = useRouter();
  const accountDetails = useSettingsAccount();
  const { addToast } = useToast();

  const [defaultName, setDefaultName] = useState(
    accountDetails?.defaultName || "",
  );
  const [defaultNameError, setDefaultNameError] = useState("");
  const defaultNameEdited = useMemo(() => {
    return (accountDetails?.defaultName || "") !== defaultName.trim();
  }, [accountDetails?.defaultName, defaultName]);

  const submitDefaultName = async () => {
    setDefaultNameError("");
    if (defaultName.trim()) {
      try {
        await clientPost(ROUTES.account.setDefaultName, {
          display_name: defaultName.trim(),
        });
        addToast("success", MESSAGES.SUCCESS_DEFAULT_NAME_SAVED);
        router.refresh();
        return true;
      } catch (e) {
        const error = e as ApiErrorResponse;
        addToast("error", error.formattedMessage);
      }
    } else {
      try {
        await clientPost(ROUTES.account.removeDefaultName);
        setDefaultName("");
        addToast("success", MESSAGES.SUCCESS_DEFAULT_NAME_REMOVED);
        router.refresh();
        return true;
      } catch (e) {
        const error = e as ApiErrorResponse;
        addToast("error", error.formattedMessage);
      }
    }
    return false;
  };

  const handleDefaultNameChange = (value: string, lengthError: boolean) => {
    setDefaultName(value);
    if (lengthError) {
      setDefaultNameError(MESSAGES.ERROR_DEFAULT_NAME_LENGTH);
    } else {
      setDefaultNameError("");
    }
  };

  return (
    <FormDialog
      type="info"
      title="Change Nickname"
      description="This name will be autofilled when filling out availability."
      trigger={
        <EmptyButton
          buttonStyle="semi-transparent"
          icon={<PencilIcon />}
          label="Edit"
          shrinkOnMobile
        />
      }
      onOpenChange={(open) => {
        if (open) {
          setDefaultName(accountDetails?.defaultName || "");
          setDefaultNameError("");
        }
      }}
      onSubmit={submitDefaultName}
      submitLabel={
        defaultName.trim().length === 0 && defaultNameEdited
          ? "Remove"
          : undefined
      }
      submitDisabled={!defaultNameEdited || !!defaultNameError}
    >
      <TextInputField
        id="defaultName"
        label="Nickname"
        value={defaultName}
        type="text"
        onChange={handleDefaultNameChange}
        error={defaultNameError}
        fieldStyle="outlined"
        maxLength={MAX_DEFAULT_NAME_LENGTH}
      />
    </FormDialog>
  );
}
