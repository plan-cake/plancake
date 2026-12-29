import { Metadata } from "next";

import EventEditor from "@/features/event/editor/editor";
import { constructMetadata } from "@/lib/utils/construct-metadata";

export function generateMetadata(): Metadata {
  return constructMetadata(
    "New Event",
    "Pick dates and times, share the link, and see when everyone's free. No account required.",
  );
}

export default function Page() {
  return <EventEditor type="new" />;
}
