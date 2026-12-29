import { Metadata } from "next";

import { constructMetadata } from "@/lib/utils/construct-metadata";

export function generateMetadata(): Metadata {
  return constructMetadata(
    "Register",
    "Create a free Plancake account to access your events from anywhere.",
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
