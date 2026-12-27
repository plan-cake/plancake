import { MESSAGES } from "@/lib/messages";

/**
 * The error codes the frontend branches on, matching `ErrorCode` in the backend's
 * `api/errors.py`.
 *
 * The backend can also return DRF's built-in codes (e.g. `required`, `invalid`,
 * `not_found`, `throttled`). Those aren't listed here unless the frontend needs to treat
 * one differently.
 */
export const ERROR_CODES = {
  SERVICE_UNAVAILABLE: "service_unavailable",
  CONFLICT: "conflict",
  CAPTCHA_FAILED: "captcha_failed",
  NOT_PARTICIPANT: "not_participant",
  NAME_TAKEN: "name_taken",
  CODE_UNAVAILABLE: "code_unavailable",
  PASSWORD_INCORRECT: "password_incorrect",
  PASSWORD_REUSED: "password_reused",
  PASSWORD_WEAK: "password_weak",
  INVALID_RESET_TOKEN: "invalid_reset_token",
} as const;

/**
 * One of the values of `ERROR_CODES`, e.g. `"name_taken"`.
 */
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * The kind of error, from drf-standardized-errors:
 * - `validation_error`: invalid input (400), usually with an error per field
 * - `client_error`: any other 4xx error
 * - `server_error`: a 5xx error
 */
export type ApiErrorType = "validation_error" | "client_error" | "server_error";

/**
 * A single error in an `ApiErrorData`.
 */
export type ApiErrorItem = {
  /** An `ErrorCode`, or one of DRF's built-in codes. */
  code: string;
  /** The message. User-facing for 4xx errors, ignored for 5xx errors. */
  detail: string;
  /** The input field the error is about (`"timeslots.0"` if nested), or `null`. */
  attr: string | null;
};

/**
 * The error body returned by the API, in drf-standardized-errors' format.
 */
export type ApiErrorData = {
  /** The kind of error. */
  type: ApiErrorType;
  /**
   * Every error from the request. A validation error can have several (one or more per
   * invalid field); any other error has exactly one.
   */
  errors: ApiErrorItem[];
};

/**
 * The error thrown by `fetchJson` when a request fails.
 *
 * It holds the API's error body together with the HTTP status, which isn't part of the
 * body. Errors that never reached the backend (a network failure, a proxy's HTML page)
 * use the same shape, so every `catch` can handle them the same way.
 */
export class ApiErrorResponse extends Error {
  /**
   * The HTTP status code returned by the API, or one set by the frontend for errors that
   * didn't come from the API (503 for a network failure, 500 for a non-API error).
   */
  readonly status: number;
  /**
   * The error data returned by the API, or a generic error if the body wasn't in the
   * `ApiErrorData` format.
   */
  readonly data: ApiErrorData;
  /**
   * The error data formatted into a string using `formatApiError`, for display in the UI.
   */
  readonly formattedMessage: string;

  /**
   * @param status The HTTP status code of the response.
   * @param data The error data from the response body.
   */
  constructor(status: number, data: ApiErrorData) {
    super(`API Error: ${status}`);
    this.name = "ApiErrorResponse";
    this.status = status;
    this.data = data;
    this.formattedMessage = formatApiError(status, data);
  }

  /**
   * Checks if any of the errors has the given code.
   *
   * @param code An `ErrorCode`, or one of DRF's built-in codes.
   * @returns `true` if at least one error has the code.
   */
  hasCode(code: ErrorCode | string): boolean {
    return this.data.errors.some((error) => error.code === code);
  }

  /**
   * Gets the first error message for an input field, including errors nested under it
   * (e.g. `"timeslots.0"` for `"timeslots"`).
   *
   * @param field The field's name in the API request, e.g. `"custom_code"`.
   * @returns The message, or `undefined` if the field has no errors.
   */
  fieldError(field: string): string | undefined {
    return this.data.errors.find(
      (error) => error.attr === field || error.attr?.startsWith(`${field}.`),
    )?.detail;
  }
}

/**
 * Narrows an unknown caught value to an `ApiErrorResponse`.
 *
 * Anything else (e.g. a bug in code inside a `try` block) is logged and wrapped as a
 * generic 500, so callers can always handle the result the same way.
 *
 * @param e The value caught by a `catch` block.
 * @returns The error itself if it's an `ApiErrorResponse`, otherwise a generic 500.
 */
export function toApiError(e: unknown): ApiErrorResponse {
  if (e instanceof ApiErrorResponse) return e;
  console.error(e);
  return new ApiErrorResponse(
    500,
    singleError("server_error", "error", MESSAGES.ERROR_GENERIC),
  );
}

/**
 * Formats the error data into one user-facing string.
 *
 * Server errors (5xx) use the frontend's own wording, since the backend's messages for
 * them aren't meant for users. Otherwise general errors come first, then field errors
 * as "Field Name: message" lines.
 *
 * @param status The HTTP status code of the response.
 * @param data The error data from the response body.
 * @returns The message to show, one error per line. Never empty.
 */
export function formatApiError(status: number, data: ApiErrorData): string {
  if (status === 503) return MESSAGES.ERROR_SERVICE_UNAVAILABLE;
  if (status >= 500 || data.type === "server_error") {
    return MESSAGES.ERROR_GENERIC;
  }

  const general = data.errors
    .filter((error) => error.attr === null)
    .map((error) => error.detail);
  const fields = data.errors
    .filter((error) => error.attr !== null)
    .map((error) => `${fieldTitle(error.attr!)}: ${error.detail}`);

  const message = [...general, ...fields].join("\n");
  return message || MESSAGES.ERROR_GENERIC;
}

/**
 * Turns an error's field name into a readable label, e.g. `"custom_code"` into
 * `"Custom Code"`. Nested fields are shown by their top-level name, so `"timeslots.0"`
 * becomes `"Timeslots"`.
 *
 * @param attr The `attr` of an `ApiErrorItem`.
 * @returns The label.
 */
function fieldTitle(attr: string): string {
  return attr
    .split(".")[0]
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Creates an `ApiErrorData` with one general error (not about any field), for errors
 * made on the frontend, like a network failure.
 *
 * @param {ApiErrorType} type The kind of error
 * @param code The error's code, e.g. `ERROR_CODES.SERVICE_UNAVAILABLE`, or `"error"` for
 * a generic one.
 * @param detail The error's message.
 * @returns The error data, as the API would return it.
 */
export function singleError(
  type: ApiErrorType,
  code: string,
  detail: string,
): ApiErrorData {
  return { type, errors: [{ code, detail, attr: null }] };
}

/**
 * Checks if a response body is in the `ApiErrorData` format.
 *
 * Anything that didn't come from the backend (e.g. from a proxy) fail this.
 *
 * @param data The parsed response body, or `null` if it wasn't JSON.
 * @returns `true` if the body is valid `ApiErrorData`.
 */
export function isApiErrorData(data: unknown): data is ApiErrorData {
  if (typeof data !== "object" || data === null) return false;
  const { type, errors } = data as { type?: unknown; errors?: unknown };
  return (
    typeof type === "string" &&
    Array.isArray(errors) &&
    errors.every(
      (error) =>
        typeof error === "object" &&
        error !== null &&
        typeof error.code === "string" &&
        typeof error.detail === "string",
    )
  );
}
