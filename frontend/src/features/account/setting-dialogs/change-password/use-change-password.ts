import { useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import { useSettingsAccount } from "@/features/account/settings/context";
import PasswordValidation from "@/features/auth/components/password-validation";
import { useCaptcha } from "@/features/captcha/use-captcha";
import { OTP_LENGTH } from "@/features/otp/constants";
import { useToast } from "@/features/system-feedback";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ERROR_CODES, toApiError } from "@/lib/utils/api/errors";

export type AuthedChangePasswordStep = "CHANGE" | "OTP" | "RESET";

export type ChangePasswordStepProps = {
  flow: ReturnType<typeof useChangePasswordFlow>;
};

export function useChangePasswordFlow() {
  const { addToast } = useToast();
  const router = useRouter();
  const { errors, handleError, clearAllErrors } = useFormErrors();
  const { email } = useSettingsAccount();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<AuthedChangePasswordStep>("CHANGE");

  // CONSOLIDATED FORM STATE
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    verificationCode: "",
    pruneSessions: false,
  });
  const [resetToken, setResetToken] = useState<string | null>(null);

  // Helper to update form fields and auto-clear their specific errors
  const updateForm = (field: keyof typeof form, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    handleError(field, "");
    handleError("api", "");
  };

  const [showCriteria, setShowCriteria] = useState(false);
  const [criteria, setCriteria] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCriteria(PasswordValidation(form.newPassword).criteria);
  }, [form.newPassword]);

  const passwordIsStrong = Object.values(criteria).every(Boolean);

  // Only the forgot password flow needs a token, since it sends an email
  const captcha = useCaptcha({ errors, handleError });

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      // The widget unmounts with the dialog, so its token and errors go with it
      captcha.reset();
      setForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
        verificationCode: "",
        pruneSessions: false,
      });
      setResetToken(null);
      setShowCriteria(false);
      setStep("CHANGE");
      clearAllErrors();
    }
  };

  const invalidForm = useMemo(() => {
    if (step === "CHANGE") {
      return !form.currentPassword || !form.newPassword
        ? MESSAGES.FORM_NOT_FILLED
        : !passwordIsStrong
          ? MESSAGES.ERROR_PASSWORD_WEAK
          : !form.confirmPassword
            ? MESSAGES.FORM_NOT_FILLED
            : form.newPassword !== form.confirmPassword
              ? MESSAGES.ERROR_PASSWORD_MISMATCH
              : Object.keys(errors).length
                ? MESSAGES.FORM_HAS_ERRORS
                : undefined;
    }
    if (step === "OTP") {
      return !form.verificationCode
        ? "Please enter the verification code."
        : Object.keys(errors).length
          ? MESSAGES.FORM_HAS_ERRORS
          : undefined;
    }
    if (step === "RESET") {
      return !form.newPassword
        ? MESSAGES.FORM_NOT_FILLED
        : !passwordIsStrong
          ? MESSAGES.ERROR_PASSWORD_WEAK
          : !form.confirmPassword
            ? MESSAGES.FORM_NOT_FILLED
            : form.newPassword !== form.confirmPassword
              ? MESSAGES.ERROR_PASSWORD_MISMATCH
              : Object.keys(errors).length
                ? MESSAGES.FORM_HAS_ERRORS
                : undefined;
    }
    return undefined;
  }, [step, form, passwordIsStrong, errors]);

  // --- API FUNCTIONS ---
  const handleForgotPassword = async (resend: boolean) => {
    const captchaToken = captcha.requireToken();
    if (!captchaToken) return false;
    clearAllErrors();

    try {
      await clientPost(ROUTES.auth.startPasswordReset, {
        email,
        captcha_token: captchaToken,
      });
      captcha.refresh();
      setStep("OTP");
      if (resend) {
        addToast("success", "Email resent.");
      }
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.hasCode(ERROR_CODES.CAPTCHA_FAILED)) {
        // The widget opens its own challenge dialog, which provides a new token
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
        return false;
      } else {
        handleError("api", error.formattedMessage);
      }
      // Tokens are single-use, so get a fresh one for the next attempt
      captcha.refresh();
      return false;
    }
  };

  const handleVerifyOTP = async () => {
    clearAllErrors();
    const codeToVerify = form.verificationCode;

    if (codeToVerify.length !== OTP_LENGTH) {
      handleError(
        "verificationCode",
        `Please enter the ${OTP_LENGTH}-digit code.`,
      );
      return false;
    }
    try {
      const { reset_token } = await clientPost(
        ROUTES.auth.checkPasswordResetCode,
        {
          email,
          verification_code: codeToVerify,
        },
      );
      setResetToken(reset_token);
      setForm((prev) => ({ ...prev, verificationCode: "" }));
      setStep("RESET");
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.status === 429) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.fieldError("verification_code")) {
        handleError("verificationCode", error.fieldError("verification_code")!);
      } else {
        handleError("api", error.formattedMessage);
      }
      return false;
    }
  };

  const handleTokenExpired = async () => {
    setResetToken(null);
    // Send a new OTP code via email
    await handleForgotPassword(false);
    // Displays above the OTP field and clears when the user types
    handleError("api", MESSAGES.ERROR_RESET_TOKEN_EXPIRED);
  };

  const handleAuthedReset = async () => {
    clearAllErrors();
    if (!form.newPassword)
      return (
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_MISSING),
        false
      );
    if (!passwordIsStrong)
      return (handleError("newPassword", MESSAGES.ERROR_PASSWORD_WEAK), false);
    if (form.newPassword !== form.confirmPassword)
      return (
        handleError("confirmPassword", MESSAGES.ERROR_PASSWORD_MISMATCH),
        false
      );

    try {
      await clientPost(ROUTES.auth.resetPassword, {
        reset_token: resetToken!,
        new_password: form.newPassword,
        prune_sessions: form.pruneSessions,
      });
      handleOpenChange(false);
      addToast("success", MESSAGES.SUCCESS_PASSWORD_CHANGED);
      router.refresh();
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.hasCode(ERROR_CODES.PASSWORD_REUSED)) {
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_REUSE);
      } else if (error.hasCode(ERROR_CODES.PASSWORD_WEAK)) {
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_WEAK);
      } else if (error.status === 429) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.hasCode(ERROR_CODES.INVALID_RESET_TOKEN)) {
        await handleTokenExpired();
      } else {
        handleError("api", error.formattedMessage);
      }
      return false;
    }
  };

  const handleChangePassword = async () => {
    clearAllErrors();
    if (!form.currentPassword) {
      handleError("currentPassword", MESSAGES.ERROR_PASSWORD_MISSING);
      return false;
    }
    if (!form.newPassword) {
      handleError("newPassword", MESSAGES.ERROR_PASSWORD_MISSING);
      return false;
    }
    if (!passwordIsStrong) {
      handleError("newPassword", MESSAGES.ERROR_PASSWORD_WEAK);
      return false;
    }
    if (form.newPassword !== form.confirmPassword) {
      handleError("confirmPassword", MESSAGES.ERROR_PASSWORD_MISMATCH);
      return false;
    }

    try {
      await clientPost(ROUTES.account.changePassword, {
        password: form.currentPassword,
        new_password: form.newPassword,
        prune_sessions: form.pruneSessions,
      });
      handleOpenChange(false);
      addToast("success", MESSAGES.SUCCESS_PASSWORD_CHANGED);
      router.refresh();
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.hasCode(ERROR_CODES.PASSWORD_INCORRECT))
        handleError("currentPassword", MESSAGES.ERROR_PASSWORD_WRONG);
      else if (error.hasCode(ERROR_CODES.PASSWORD_REUSED))
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_REUSE);
      else if (error.hasCode(ERROR_CODES.PASSWORD_WEAK))
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_WEAK);
      else handleError("api", error.formattedMessage);
      return false;
    }
  };

  return {
    open,
    step,
    form,
    updateForm,
    invalidForm,
    errors,
    handleError,
    captcha,
    criteria,
    showCriteria,
    setShowCriteria,
    passwordIsStrong,
    handleOpenChange,
    handleForgotPassword,
    handleVerifyOTP,
    handleAuthedReset,
    handleChangePassword,
  };
}
