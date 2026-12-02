import { LucideIcon, TriangleAlertIcon } from "lucide-react";

import { cn } from "@/lib/utils/classname";

export default function EventEditorField({
  icon: Icon,
  name,
  error = false,
  children,
}: {
  icon: LucideIcon;
  name: string;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label
        className={cn(
          "flex items-center gap-2 font-bold",
          error && "text-error",
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={2} />
        {name}
        {error && (
          <TriangleAlertIcon className="text-error h-4 w-4" strokeWidth={2} />
        )}
      </label>
      {children}
    </div>
  );
}
