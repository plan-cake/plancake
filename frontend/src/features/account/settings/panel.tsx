export default function SettingsPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-panel flex flex-col gap-4 rounded-3xl p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm leading-tight opacity-75">{subtitle}</p>
      </div>

      <div className="w-fit">{children}</div>
    </div>
  );
}
