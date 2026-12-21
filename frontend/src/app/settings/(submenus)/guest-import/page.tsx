import SettingsPanel from "@/features/account/settings/panel";
import LinkButton from "@/features/button/components/link";
import GuestSummary from "@/features/guest-import/components/guest-summary";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { serverGet } from "@/lib/utils/api/server-fetch";

export default async function Page() {
  const guestSummary = await serverGet(ROUTES.guestImport.getSummary);
  const events = guestSummary.created_events;
  const availabilities = guestSummary.participated_events;

  return (
    <SettingsPanel
      title="Guest Import"
      subtitle="If you created events or submitted availability while not signed in,
          you can transfer that data to your account here."
    >
      <p className="text-sm leading-tight opacity-75">
        Guest data is saved per browser, so sign in on each one you{"'"}
        ve used to import everything.
      </p>

      {events > 0 || availabilities > 0 ? (
        <>
          <GuestSummary events={events} availabilities={availabilities} />
          <div className="w-fit">
            <LinkButton
              buttonStyle="primary"
              label="Review and Import"
              href="/guest-import/import"
            />
          </div>
        </>
      ) : (
        <div className="opacity-75">No guest data found.</div>
      )}
    </SettingsPanel>
  );
}
