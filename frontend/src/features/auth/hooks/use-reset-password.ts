import { useEffect, useMemo, useState } from "react";

import PasswordValidation from "@/features/auth/components/password-validation";
import { OTP_LENGTH } from "@/features/otp/constants";
import { useToast } from "@/features/system-feedback";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client-fetch";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse } from "@/lib/utils/api/fetch-wrapper";

export type PasswordResetStep = "EMAIL" | "OTP" | "RESET" | "SUCCESS";

export function useResetPasswordFlow() {
  const { addToast } = useToast();
  const { errors, handleError, clearAllErrors } = useFormErrors();

  const [step, setStep] = useState<PasswordResetStep>("EMAIL");

  const [form, setForm] = useState({
    email: "",
    verificationCode: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [resetToken, setResetToken] = useState<string | null>(null);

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

  // CAPTCHA STATES
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaInitError, setCaptchaInitError] = useState(false);
  // Tokens are single-use, so changing the key remounts the widget for a fresh one
  const [captchaKey, setCaptchaKey] = useState(0);
  const refreshCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((key) => key + 1);
  };

  const invalidForm = useMemo(() => {
    switch (step) {
      case "EMAIL":
        return captchaInitError
          ? MESSAGES.ERROR_CAPTCHA_BLOCKED
          : !form.email || !form.email.trim()
            ? "Please enter an email address."
            : Object.keys(errors).length
              ? MESSAGES.FORM_HAS_ERRORS
              : undefined;
      case "OTP":
        return !form.verificationCode || !form.verificationCode.trim()
          ? "Please enter the verification code."
          : Object.keys(errors).length
            ? MESSAGES.FORM_HAS_ERRORS
            : undefined;
      case "RESET":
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
      default:
        return undefined;
    }
  }, [step, form, passwordIsStrong, errors, captchaInitError]);

  // API FUNCTIONS
  const handleEmailSubmit = async (resend: boolean) => {
    clearAllErrors();

    if (!form.email || !form.email.trim()) {
      handleError("email", MESSAGES.ERROR_EMAIL_MISSING);
      return false;
    }
    if (captchaInitError) {
      handleError("captcha", MESSAGES.ERROR_CAPTCHA_BLOCKED);
      return false;
    }
    if (!captchaToken) {
      handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
      return false;
    }

    try {
      await clientPost(ROUTES.auth.startPasswordReset, {
        email: form.email,
        captcha_token: captchaToken,
      });
      refreshCaptcha();
      setStep("OTP");
      if (resend) {
        addToast("success", "Email resent.");
      }
      return true;
    } catch (e) {
      const error = e as ApiErrorResponse;
      if (error.captchaFailed) {
        // The widget opens its own challenge dialog, which provides a new token
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
        return false;
      }
      refreshCaptcha();
      if (error.rateLimited) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.data.error.email) {
        handleError("email", error.data.error.email[0]);
      } else {
        handleError("api", error.formattedMessage);
      }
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
          email: form.email,
          verification_code: codeToVerify,
        },
      );
      setResetToken(reset_token);
      setForm((prev) => ({ ...prev, verificationCode: "" }));
      setStep("RESET");
      return true;
    } catch (e) {
      const error = e as ApiErrorResponse;
      handleError(
        "verificationCode",
        error.formattedMessage.split("Verification Code: ")[1] ||
          error.formattedMessage,
      );
      return false;
    }
  };

  const handleTokenExpired = async () => {
    setResetToken(null);
    // Send a new OTP code via email
    await handleEmailSubmit(false);
    // Displays above the OTP field and clears when the user types
    handleError("api", MESSAGES.ERROR_RESET_TOKEN_EXPIRED);
  };

  const handleResetPassword = async () => {
    clearAllErrors();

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
      await clientPost(ROUTES.auth.resetPassword, {
        reset_token: resetToken!,
        new_password: form.newPassword,
        prune_sessions: true,
      });
      setStep("SUCCESS");
      return true;
    } catch (e) {
      const error = e as ApiErrorResponse;
      if (error.data?.error?.["new_password"]) {
        handleError("newPassword", MESSAGES.ERROR_PASSWORD_REUSE);
      } else if (error.rateLimited) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.data?.error?.reset_token) {
        await handleTokenExpired();
      } else {
        handleError("api", error.formattedMessage);
      }
      return false;
    }
  };

  return {
    step,
    form,
    updateForm,
    invalidForm,
    errors,
    handleError,
    captchaKey,
    captchaInitError,
    setCaptchaToken,
    setCaptchaInitError,
    criteria,
    showCriteria,
    setShowCriteria,
    passwordIsStrong,
    handleEmailSubmit,
    handleVerifyOTP,
    handleResetPassword,
  };
}
