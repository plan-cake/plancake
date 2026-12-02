"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import Captcha from "@/components/captcha";
import AuthPageLayout from "@/components/layout/auth-page";
import LinkText from "@/components/link-text";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordCriteria, setPasswordCriteria] = useState({});
  const [showPasswordCriteria, setShowPasswordCriteria] = useState(false);
  const router = useRouter();
  const isMobile = useCheckMobile();

  // CAPTCHA STATES
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaInitError, setCaptchaInitError] = useState(false);

  // TOASTS AND ERROR STATES
  const { errors, handleError, clearAllErrors } = useFormErrors();

  const passwordIsStrong = useCallback(() => {
    return Object.values(passwordCriteria).every((value) => value === true);
  }, [passwordCriteria]);

  // CHECK FIELDS
  const invalidForm = useMemo(() => {
    return captchaInitError
      ? MESSAGES.ERROR_CAPTCHA_BLOCKED
      : !email || !email.trim() || !password
        ? MESSAGES.FORM_NOT_FILLED
        : !passwordIsStrong()
          ? MESSAGES.ERROR_PASSWORD_WEAK
          : !confirmPassword
            ? MESSAGES.FORM_NOT_FILLED
            : password !== confirmPassword
              ? MESSAGES.ERROR_PASSWORD_MISMATCH
              : Object.keys(errors).length
                ? MESSAGES.FORM_HAS_ERRORS
                : undefined;
  }, [
    captchaInitError,
    email,
    password,
    confirmPassword,
    passwordIsStrong,
    errors,
  ]);

  const handleEmailChange = (value: string) => {
    handleError("email", "");
    handleError("api", "");
    setEmail(value);
  };

  const handlePasswordChange = (value: string) => {
    handleError("password", "");
    handleError("api", "");
    setPassword(value);
  };

  const handleConfirmPasswordChange = (value: string) => {
    handleError("confirmPassword", "");
    handleError("api", "");
    setConfirmPassword(value);
  };

  useEffect(() => {
    const { criteria } = PasswordValidation(password);
    setPasswordCriteria(criteria);
  }, [password]);

  const handleSubmit = async () => {
    clearAllErrors();

    if (!email) {
      handleError("email", MESSAGES.ERROR_EMAIL_MISSING);
      return false;
    }
    if (!password) {
      handleError("password", MESSAGES.ERROR_PASSWORD_MISSING);
      return false;
    }
    if (!passwordIsStrong()) {
      handleError("password", MESSAGES.ERROR_PASSWORD_WEAK);
      return false;
    }
    if (confirmPassword !== password) {
      handleError("confirmPassword", MESSAGES.ERROR_PASSWORD_MISMATCH);
      return false;
    }
    if (!captchaToken) {
      handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
      return false;
    }

    try {
      await clientPost(ROUTES.auth.register, {
        email,
        password,
        captcha_token: captchaToken,
      });
      sessionStorage.setItem("register_email", email);
      router.push("/register/email-sent");
      return true;
    } catch (e) {
      const error = e as ApiErrorResponse;
      if (error.rateLimited) {
        handleError("rate_limit", error.formattedMessage);
      } else if (error.captchaFailed) {
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
      } else if (error.formattedMessage.includes("Email:")) {
        handleError("email", error.formattedMessage.split("Email:")[1].trim());
      } else if (error.formattedMessage.includes("Password:")) {
        handleError(
          "password",
          error.formattedMessage.split("Password:")[1].trim(),
        );
      } else {
        handleError("api", error.formattedMessage);
      }
      return false;
    }
  };

  return (
    <AuthPageLayout
      title="register"
      rateLimitError={errors.rate_limit}
      fields={[
        // Email
        <TextInputField
          key="email"
          id="email"
          type="email"
          label="Email*"
          value={email}
          onChange={handleEmailChange}
          fieldStyle="outlined"
          error={errors.email || errors.api}
        />,

        // Password
        <TextInputField
          key="password"
          id="password"
          type="password"
          label="Password*"
          value={password}
          onChange={(value) => {
            handlePasswordChange(value);
          }}
          onFocus={() => setShowPasswordCriteria(true)}
          onBlur={() => {
            if (!password || passwordIsStrong()) {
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
    >
      <div className="space-y-4">
        <Captcha
          backendVerificationFailed={!!errors.captcha}
          onTokenChange={setCaptchaToken}
          onClearBackendError={() => handleError("captcha", "")}
          onInitError={() => setCaptchaInitError(true)}
        />
        <div className="flex w-full justify-end">
          <ActionButton
            buttonStyle="primary"
            label="Register"
            tooltip={invalidForm}
            onClick={handleSubmit}
            disabled={(!isMobile && !!invalidForm) || captchaInitError}
            loadOnSuccess
          />
        </div>
      </div>
      <div className="border-foreground/50 mt-4 flex justify-between border-t pt-2 text-xs">
        <Link href="/forgot-password">
          <LinkText>Forgot password?</LinkText>
        </Link>
        <div>
          Already have an account?{" "}
          <Link href="/login">
            <LinkText>Login!</LinkText>
          </Link>
        </div>
      </div>
    </AuthPageLayout>
  );
}
