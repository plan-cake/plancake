import HeaderSpacer from "@/features/header/components/header-spacer";

export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-4 px-6 pb-6">
      <HeaderSpacer />

      <h1 className="text-2xl font-bold">Account Settings</h1>

      <div className="flex flex-col gap-6 md:flex-row md:gap-12">
        <div className="bg-loading h-8 w-full rounded-3xl md:w-64" />
        <div className="bg-loading h-68 w-full max-w-2xl rounded-3xl" />
      </div>
    </div>
  );
}
