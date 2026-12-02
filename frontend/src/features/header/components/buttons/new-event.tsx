import { PlusIcon } from "lucide-react";
import { usePathname } from "next/navigation";

import LinkButton from "@/features/button/components/link";
import { ButtonStyle } from "@/features/button/props";

export default function NewEventButton() {
  const pathname = usePathname();

  if (pathname === "/new-event") {
    return null;
  }

  let style: ButtonStyle = "frosted glass inset";

  if (pathname === "/dashboard" || pathname === "/") {
    style = "primary";
  }

  return (
    <LinkButton
      buttonStyle={style}
      icon={<PlusIcon />}
      label="New Event"
      shrinkOnMobile
      href="/new-event"
      hotkey={{
        keys: "shift+n",
        type: "shortcut",
      }}
    />
  );
}
