"use client";

import { useEffect } from "react";

import ErrorPage from "@/components/error-page";
import { MESSAGES } from "@/lib/messages";

/**
 * The fallback for errors no page handled, like a crash while rendering.
 *
 * API errors on server pages don't end up here: those pages render `ErrorPage`
 * themselves, since Next.js hides a thrown error's message in production.
 */
export default function EventErrorPage({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorPage
      status={500}
      title={MESSAGES.ERROR_PAGE_TITLE}
      message={MESSAGES.ERROR_PAGE_CRASH}
    />
  );
}
