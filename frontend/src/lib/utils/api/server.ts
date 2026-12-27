import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

import { getAuthCookieString } from "@/lib/utils/api/cookie-utils";
import { InferReq, InferRes } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse, toApiError } from "@/lib/utils/api/errors";
import { fetchJson } from "@/lib/utils/api/fetch-json";

/**
 * What a server action returns. Server actions can't throw errors to the browser, so
 * they report failure with a message to show instead.
 */
export type ActionResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Gets the user's browser info and IP address from the incoming request, so the API
 * sees the user's details instead of our server's.
 *
 * @returns The headers to send to the API.
 */
async function getForwardedHeaders(): Promise<Record<string, string>> {
  const headerList = await headers();
  const forwarded: Record<string, string> = {};

  const userAgent = headerList.get("user-agent");
  if (userAgent) forwarded["User-Agent"] = userAgent;

  const xForwardedFor = headerList.get("x-forwarded-for");
  if (xForwardedFor) forwarded["X-Forwarded-For"] = xForwardedFor;

  return forwarded;
}

/**
 * Sends a GET request to the API from the server, as the current user.
 *
 * For loading a page's data, use `safeServerGet` instead.
 *
 * @param endpoint The endpoint to call, from `ROUTES`.
 * @param params The query parameters to send.
 * @param options Fetch options to override the defaults.
 * @returns The API's response.
 * @throws {ApiErrorResponse} If the request fails.
 */
export async function serverGet<T extends { url: string }>(
  endpoint: T,
  params?: InferReq<T>,
  options?: RequestInit,
): Promise<InferRes<T>> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;

  let queryString = "";
  if (params && Object.keys(params).length > 0) {
    queryString = `?${new URLSearchParams(params).toString()}`;
  }

  const url = `${baseUrl}${endpoint.url}${queryString}`;

  const cookieString = await getAuthCookieString();
  const forwardedHeaders = await getForwardedHeaders();

  const requestOptions: RequestInit = {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieString,
      ...forwardedHeaders,
    },
    ...options,
  };

  return (await fetchJson(url, requestOptions)) as InferRes<T>;
}

export type ServerResult<T> =
  | { data: T; error: null }
  | { data: null; error: ApiErrorResponse };

/**
 * Like `serverGet`, but returns the error instead of throwing it. Use this to load a
 * page's data, so the page can show the error with `ErrorPage`.
 *
 * Pages can't just throw the error: in production, Next.js hides the error's message,
 * so the user would only see a generic error.
 *
 * @param endpoint The endpoint to call, from `ROUTES`.
 * @param params The query parameters to send.
 * @param options Fetch options to override the defaults.
 * @returns The data, or the error if the request failed.
 */
export async function safeServerGet<T extends { url: string }>(
  endpoint: T,
  params?: InferReq<T>,
  options?: RequestInit,
): Promise<ServerResult<InferRes<T>>> {
  try {
    return { data: await serverGet(endpoint, params, options), error: null };
  } catch (e) {
    unstable_rethrow(e);
    return { data: null, error: toApiError(e) };
  }
}

/**
 * Sends a POST request to the API from the server, as the current user.
 *
 * @param endpoint The endpoint to call, from `ROUTES`.
 * @param body The data to send.
 * @param options Fetch options to override the defaults.
 * @returns The API's response.
 * @throws {ApiErrorResponse} If the request fails.
 */
export async function serverPost<T extends { url: string }>(
  endpoint: T,
  body?: InferReq<T>,
  options?: RequestInit,
): Promise<InferRes<T>> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  const url = `${baseUrl}${endpoint.url}`;
  const cookieString = await getAuthCookieString();
  const forwardedHeaders = await getForwardedHeaders();

  const requestOptions: RequestInit = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieString,
      ...forwardedHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
    ...options,
  };

  return (await fetchJson(url, requestOptions)) as InferRes<T>;
}
