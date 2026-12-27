import { notFound } from "next/navigation";

import { MESSAGES } from "@/lib/messages";
import { ApiErrorResponse } from "@/lib/utils/api/errors";

/**
 * Information passed for `ErrorPage` (in error.tsx) will show
 */
export type PageError = {
  status: number;
  title: string;
  message: string;
};

const TITLES: Record<number, string> = {
  500: MESSAGES.ERROR_PAGE_TITLE_SERVER,
  503: MESSAGES.ERROR_PAGE_TITLE_UNAVAILABLE,
};

/**
 * Turns an API error from a server page's request into what `ErrorPage` shows.
 *
 * A 404 shows the Next.js not found page instead, so this doesn't return for one.
 */
export function toPageError(error: ApiErrorResponse): PageError {
  if (error.status === 404) {
    notFound();
  }
  return {
    status: error.status,
    title: TITLES[error.status] ?? MESSAGES.ERROR_PAGE_TITLE,
    message: error.formattedMessage,
  };
}
