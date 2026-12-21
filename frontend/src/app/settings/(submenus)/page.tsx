"use client";

import React, { useState } from "react";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import TextInputField from "@/components/text-input-field";
import { MAX_DEFAULT_NAME_LENGTH } from "@/features/account/constants";
import { useSettingsAccount } from "@/features/account/settings/context";
import SettingsPanel from "@/features/account/settings/panel";
import ActionButton from "@/features/button/components/action";
import { useToast } from "@/features/system-feedback/toast/context";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client-fetch";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse } from "@/lib/utils/api/fetch-wrapper";
import { cn } from "@/lib/utils/classname";

export default function Page() {
  const router = useRouter();
  const accountDetails = useSettingsAccount();
  const { addToast } = useToast();

  const [defaultName, setDefaultName] = useState(
    accountDetails?.defaultName || "",
  );
  const [defaultNameError, setDefaultNameError] = useState("");

  const isEditingDefaultName =
    defaultName !== (accountDetails?.defaultName || "");

  const applyDefaultName = async () => {
    if (!isEditingDefaultName) return;
    setDefaultNameError("");
    try {
      if (defaultName) {
        try {
          await clientPost(ROUTES.account.setDefaultName, {
            display_name: defaultName,
          });
          addToast("success", MESSAGES.SUCCESS_DEFAULT_NAME_SAVED);
          router.refresh();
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
        } catch (e) {
          const error = e as ApiErrorResponse;
          addToast("error", error.formattedMessage);
        }
      }
    } catch (e) {
      console.error("Fetch error:", e);
      addToast("error", MESSAGES.ERROR_GENERIC);
    }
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
    <SettingsPanel title="Profile" stretchItems>
      <DetailsField name="Email">{accountDetails?.email}</DetailsField>

      <DetailsField
        name="Nickname"
        description="This name will be autofilled when filling out your availability.
          Change or remove it anytime!"
        gap
      >
        <form onSubmit={(e) => e.preventDefault()} className="flex">
          <div className="flex-1">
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
          </div>
          <div
            className={cn(
              "flex shrink-0 gap-2 overflow-hidden rounded-r-full transition-[width] duration-300 ease-in-out",
              isEditingDefaultName ? "w-12" : "w-0",
            )}
          >
            <div />
            <ActionButton
              type="submit"
              buttonStyle="primary"
              icon={<CheckIcon />}
              onClick={async () => await applyDefaultName()}
            />
          </div>
        </form>
      </DetailsField>
    </SettingsPanel>
  );
}

function DetailsField({
  name,
  description,
  gap = false,
  children,
}: {
  name: string;
  description?: string;
  gap?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={gap ? "flex flex-col gap-2" : ""}>
      <h3 className="font-bold">{name}</h3>
      {children}
      {description && <p className="text-sm opacity-75">{description}</p>}
    </div>
  );
}
