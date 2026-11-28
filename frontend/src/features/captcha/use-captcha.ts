import { useState } from "react";

import type { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";

type FormErrors = Pick<
  ReturnType<typeof useFormErrors>,
  "errors" | "handleError"
>;

export function useCaptcha({ errors, handleError }: FormErrors) {
  const [token, setToken] = useState<string | null>(null);
  const [initError, setInitError] = useState(false);
  // Tokens are single-use, so changing the key remounts the widget for a fresh one
  const [key, setKey] = useState(0);

  /** Discards the current token and remounts the widget to get a new one. */
  const refresh = () => {
    setToken(null);
    setKey((k) => k + 1);
  };

  /** Clears all state, for when the widget unmounts (e.g. a dialog closing). */
  const reset = () => {
    setToken(null);
    setInitError(false);
  };

  /** The CAPTCHA error, or null if there is none. */
  const error = initError
    ? MESSAGES.ERROR_CAPTCHA_BLOCKED
    : !token
      ? MESSAGES.ERROR_CAPTCHA_FAILED
      : null;

  /** Returns the token if one is ready; otherwise shows the CAPTCHA error and returns null. */
  const requireToken = (): string | null => {
    if (error || !token) {
      handleError("captcha", error ?? MESSAGES.ERROR_CAPTCHA_FAILED);
      return null;
    }
    return token;
  };

  const widgetProps = {
    backendVerificationFailed: !!errors.captcha,
    onTokenChange: setToken,
    onClearBackendError: () => handleError("captcha", ""),
    onInitError: () => setInitError(true),
  };

  return {
    token,
    initError,
    key,
    error,
    refresh,
    reset,
    requireToken,
    widgetProps,
  };
}
