import type { Metadata } from "next";

// Event pages are only meant for people with the link, so keep them out of search
export const metadata: Metadata = {
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
