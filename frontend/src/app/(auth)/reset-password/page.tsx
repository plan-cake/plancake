"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { notFound, useRouter, useSearchParams } from "next/navigation";

import AuthPageLayout from "@/components/layout/auth-page";
import TextInputField from "@/components/text-input-field";
import PasswordValidation from "@/features/auth/components/password-validation";
import ActionButton from "@/features/button/components/action";
import useCheckMobile from "@/lib/hooks/use-check-mobile";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client-fetch";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse } from "@/lib/utils/api/fetch-wrapper";

export default function Page() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordCriteria, setPasswordCriteria] = useState({});
  const [showPasswordCriteria, setShowPasswordCriteria] = useState(false);
  const router = useRouter();
  const isMobile = useCheckMobile();

  const searchParams = useSearchParams();
  const pwdResetToken = searchParams.get("token");
  if (!pwdResetToken) {
    notFound(); // If no token is provided, show 404 page
  }

  const passwordIsStrong = useCallback(() => {
    return Object.values(passwordCriteria).every((value) => value === true);
  }, [passwordCriteria]);

  // TOASTS AND ERROR STATES
  const { errors, handleError, clearAllErrors } = useFormErrors();

  // CHECK FIELDS
  const invalidForm = useMemo(() => {
    return !newPassword
      ? MESSAGES.FORM_NOT_FILLED
      : !passwordIsStrong()
        ? MESSAGES.ERROR_PASSWORD_WEAK
        : !confirmPassword
          ? MESSAGES.FORM_NOT_FILLED
          : newPassword !== confirmPassword
            ? MESSAGES.ERROR_PASSWORD_MISMATCH
            : Object.keys(errors).length
              ? MESSAGES.FORM_HAS_ERRORS
              : undefined;
  }, [newPassword, passwordIsStrong, confirmPassword, errors]);

  const handleNewPasswordChange = (value: string) => {
    handleError("password", "");
    handleError("api", "");
    setNewPassword(value);
  };

  const handleConfirmPasswordChange = (value: string) => {
    handleError("confirmPassword", "");
    handleError("api", "");
    setConfirmPassword(value);
  };

  useEffect(() => {
    const { criteria } = PasswordValidation(newPassword);
    setPasswordCriteria(criteria);
  }, [newPassword]);

  const handleSubmit = async () => {
    clearAllErrors();

    if (!newPassword) {
      handleError("password", MESSAGES.ERROR_PASSWORD_MISSING);
      return false;
    }
    if (!passwordIsStrong()) {
      handleError("password", MESSAGES.ERROR_PASSWORD_WEAK);
      return false;
    }
    if (newPassword !== confirmPassword) {
      handleError("confirmPassword", MESSAGES.ERROR_PASSWORD_MISMATCH);
      return false;
    }

    try {
      await clientPost(ROUTES.auth.resetPassword, {
        reset_token: pwdResetToken,
        new_password: newPassword,
      });
      router.push("/reset-password/success");
      return true;
    } catch (e) {
      const error = e as ApiErrorResponse;
      if (error.status === 404) {
        handleError("api", MESSAGES.ERROR_RESET_TOKEN_INVALID);
      } else if (error.data.error?.["new_password"]) {
        handleError("password", MESSAGES.ERROR_PASSWORD_REUSE);
      } else {
        handleError("api", error.formattedMessage);
      }
      return false;
    }
  };

  return (
    <AuthPageLayout
      title="reset password"
      fields={[
        // New Password
        <TextInputField
          key="password"
          id="password"
          type="password"
          label="New Password*"
          value={newPassword}
          onChange={(value) => {
            handleNewPasswordChange(value);
          }}
          onFocus={() => setShowPasswordCriteria(true)}
          onBlur={() => {
            if (!newPassword || passwordIsStrong()) {
              setShowPasswordCriteria(false);
            }
          }}
          fieldStyle="outlined"
          error={errors.password || errors.api}
          showPasswordCriteria={showPasswordCriteria}
          passwordCriteria={passwordCriteria}
        />,

        // Retype Password
        <TextInputField
          key="confirmPassword"
          id="confirmPassword"
          type="password"
          label="Retype Password*"
          value={confirmPassword}
          onChange={handleConfirmPasswordChange}
          fieldStyle="outlined"
          error={errors.confirmPassword || errors.api}
        />,
      ]}
      rateLimitError={errors.rate_limit}
    >
      <div className="flex w-full justify-end">
        <ActionButton
          buttonStyle="primary"
          label="Change Password"
          tooltip={invalidForm}
          onClick={handleSubmit}
          disabled={!isMobile && !!invalidForm}
          loadOnSuccess
        />
      </div>
    </AuthPageLayout>
  );
}
