import { cn } from "@/lib/utils/classname";

export default function SettingsPanel({
  title,
  subtitle,
  stretchItems = false,
  dangerStyle = false,
  children,
}: {
  title: string;
  subtitle?: string;
  stretchItems?: boolean;
  dangerStyle?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        dangerStyle ? "bg-error/25" : "bg-panel",
        "flex flex-col items-start gap-4 rounded-3xl p-6",
        stretchItems ? "items-stretch" : "items-start",
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        {subtitle && (
          <p className="text-sm leading-tight opacity-75">{subtitle}</p>
        )}
      </div>

      {children}
    </div>
  );
}
