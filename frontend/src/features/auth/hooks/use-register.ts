import { useEffect, useMemo, useState } from "react";

import PasswordValidation from "@/features/auth/components/password-validation";
import { useCaptcha } from "@/features/captcha/use-captcha";
import { OTP_LENGTH } from "@/features/otp/constants";
import { useToast } from "@/features/system-feedback/toast/context";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ERROR_CODES, toApiError } from "@/lib/utils/api/errors";

export type RegisterStep = "REGISTRATION" | "OTP" | "SUCCESS";

export function useRegisterFlow() {
  const { addToast } = useToast();
  const { errors, handleError, clearAllErrors } = useFormErrors();

  const captcha = useCaptcha({ errors, handleError });

  const [step, setStep] = useState<RegisterStep>("REGISTRATION");

  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    verificationCode: "",
  });

  const updateForm = (field: keyof typeof form, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    handleError(field, "");
    handleError("api", "");
  };

  const [showCriteria, setShowCriteria] = useState(false);
  const [criteria, setCriteria] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCriteria(PasswordValidation(form.password).criteria);
  }, [form.password]);

  const passwordIsStrong = Object.values(criteria).every(Boolean);

  const invalidForm = useMemo(() => {
    switch (step) {
      case "REGISTRATION":
        return captcha.error
          ? captcha.error
          : !form.email || !form.email.trim() || !form.password
            ? MESSAGES.FORM_NOT_FILLED
            : !passwordIsStrong
              ? MESSAGES.ERROR_PASSWORD_WEAK
              : !form.confirmPassword
                ? MESSAGES.FORM_NOT_FILLED
                : form.password !== form.confirmPassword
                  ? MESSAGES.ERROR_PASSWORD_MISMATCH
                  : Object.keys(errors).length
                    ? MESSAGES.FORM_HAS_ERRORS
                    : undefined;
      case "OTP":
        return !form.verificationCode || !form.verificationCode.trim()
          ? "Please enter the verification code."
          : Object.keys(errors).length
            ? MESSAGES.FORM_HAS_ERRORS
            : undefined;
      default:
        return undefined;
    }
  }, [step, form, passwordIsStrong, errors, captcha.error]);

  // API FUNCTIONS
  const handleRegister = async () => {
    clearAllErrors();

    if (!form.email || !form.email.trim()) {
      handleError("email", MESSAGES.ERROR_EMAIL_MISSING);
      return false;
    }
    if (!form.password) {
      handleError("password", MESSAGES.ERROR_PASSWORD_MISSING);
      return false;
    }
    if (!passwordIsStrong) {
      handleError("password", MESSAGES.ERROR_PASSWORD_WEAK);
      return false;
    }
    if (form.password !== form.confirmPassword) {
      handleError("confirmPassword", MESSAGES.ERROR_PASSWORD_MISMATCH);
      return false;
    }

    const captchaToken = captcha.requireToken();
    if (!captchaToken) return false;

    try {
      await clientPost(ROUTES.auth.register, {
        email: form.email,
        password: form.password,
        captcha_token: captchaToken,
      });
      captcha.refresh();
      setStep("OTP");
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.status === 429) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.hasCode(ERROR_CODES.CAPTCHA_FAILED)) {
        // The widget opens its own challenge dialog, which provides a new token
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
        return false;
      } else if (error.fieldError("email")) {
        handleError("email", error.fieldError("email")!);
      } else if (error.fieldError("password")) {
        handleError("password", error.fieldError("password")!);
      } else {
        handleError("api", error.formattedMessage);
      }
      // Tokens are single-use, so get a fresh one for the next attempt
      captcha.refresh();
      return false;
    }
  };

  const handleResendEmail = async () => {
    if (await handleRegister()) {
      addToast("success", "Email resent.");
      return true;
    }
    return false;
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
      await clientPost(ROUTES.auth.verifyEmail, {
        email: form.email,
        verification_code: codeToVerify,
      });
      setStep("SUCCESS");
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

  return {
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
    handleRegister,
    handleResendEmail,
    handleVerifyOTP,
  };
}
