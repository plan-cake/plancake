import { Metadata } from "next";

import { constructMetadata } from "@/lib/utils/construct-metadata";

export function generateMetadata(): Metadata {
  return constructMetadata(
    "Forgot Password",
    "Forgot your Plancake account password? Reset it here.",
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
