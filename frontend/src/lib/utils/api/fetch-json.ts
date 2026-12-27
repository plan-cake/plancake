import { MESSAGES } from "@/lib/messages";
import {
  ApiErrorResponse,
  ERROR_CODES,
  isApiErrorData,
  singleError,
} from "@/lib/utils/api/errors";

/**
 * A fetch API wrapper that directly returns JSON data.
 *
 * If the status is not in the 200-299 range, an `ApiErrorResponse` is thrown with the
 * error data from the response. Any body that isn't in the `ApiErrorData` format (e.g.
 * an HTML page from a proxy) is replaced with a generic error, keeping the real status.
 *
 * If the fetch call itself fails (e.g. a network error), a 503 error is thrown.
 *
 * @param url The URL to fetch.
 * @param options The options to pass to the fetch call.
 * @returns The JSON data from the response, if the call was successful.
 */
export async function fetchJson(
  url: string,
  options: RequestInit,
): Promise<object> {
  let response: Response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new ApiErrorResponse(
      503,
      singleError(
        "server_error",
        ERROR_CODES.SERVICE_UNAVAILABLE,
        MESSAGES.ERROR_SERVICE_UNAVAILABLE,
      ),
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (response.ok) {
    if (data !== null) return data as object;
    throw new ApiErrorResponse(
      502,
      singleError("server_error", "error", MESSAGES.ERROR_SERVICE_UNAVAILABLE),
    );
  }

  throw new ApiErrorResponse(
    response.status,
    isApiErrorData(data)
      ? data
      : singleError(
          response.status >= 500 ? "server_error" : "client_error",
          "error",
          MESSAGES.ERROR_GENERIC,
        ),
  );
}
