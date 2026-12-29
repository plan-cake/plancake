import { Metadata } from "next";

import { constructMetadata } from "@/lib/utils/construct-metadata";

export function generateMetadata(): Metadata {
  return constructMetadata(
    "Login",
    "Log in to your Plancake account to continue planning from any device.",
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
