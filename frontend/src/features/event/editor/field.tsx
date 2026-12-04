import { LucideIcon, TriangleAlertIcon } from "lucide-react";

import InfoPoint, { InfoPointProps } from "@/components/info-point";
import { cn } from "@/lib/utils/classname";

export default function EventEditorField({
  icon: Icon,
  name,
  infoPoint,
  error = false,
  children,
}: {
  icon: LucideIcon;
  name: string;
  infoPoint?: InfoPointProps;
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
        {error ? (
          <TriangleAlertIcon
            className="text-error h-4 w-4 shrink-0"
            strokeWidth={2}
          />
        ) : (
          <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
        )}
        {name}
        {infoPoint && (
          <InfoPoint
            title={infoPoint.title}
            description={infoPoint.description}
            tooltipContent={infoPoint.tooltipContent}
            drawerContent={infoPoint.drawerContent}
            drawerNesting={infoPoint.drawerNesting}
            className="h-5 w-5"
          />
        )}
      </label>
      {children}
    </div>
  );
}
