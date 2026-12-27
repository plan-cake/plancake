"use client";

import { useEffect } from "react";

import { MESSAGES } from "@/lib/messages";
import "@/styles/globals.css";

/**
 * The last-resort error page, for when the root layout itself crashes.
 *
 * It replaces the whole app, header and providers included, so it can't use components
 * that need them (like `ActionButton`).
 */
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <div className="flex h-screen flex-col items-center justify-center p-8 text-center">
          <h1 className="text-lion-400 mb-4 text-5xl font-bold">500</h1>
          <h2 className="mb-4 text-xl font-bold">
            {MESSAGES.ERROR_PAGE_TITLE}
          </h2>
          <p className="mb-6 max-w-md">{MESSAGES.ERROR_PAGE_CRASH}</p>
          <button
            type="button"
            className="bg-lion-400 rounded-full px-6 py-2 font-bold text-white"
            onClick={() => window.location.reload()}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
