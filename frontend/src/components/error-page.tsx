"use client";

import ActionButton from "@/features/button/components/action";
import type { PageError } from "@/lib/utils/api/page-error";

/**
 * A full-page error, with a button that reloads the page to try again.
 *
 * Server pages render it for API errors (see `toPageError`), and `app/error.tsx` for
 * anything else.
 */
export default function ErrorPage({ status, title, message }: PageError) {
  return (
    <div className="flex h-screen flex-col items-center justify-center rounded-lg p-8 text-center">
      <h1 className="font-display dark:text-lion text-lion-400 mb-4 block text-5xl leading-none md:text-[13rem]">
        {status}
      </h1>
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      <p className="mb-6 max-w-md whitespace-pre-line">{message}</p>

      <ActionButton
        buttonStyle="primary"
        label="Try Again"
        onClick={() => window.location.reload()}
      />
    </div>
  );
}
