import { Metadata } from "next";

import ClientPage from "@/app/(event)/[event-code]/page-client";
import ErrorPage from "@/components/error-page";
import { EventCodePageProps } from "@/features/event/code-page-props";
import SyncEventCodeUrl from "@/features/event/components/sync-event-code-url";
import { getCachedEventDetails } from "@/features/event/editor/fetch-data";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { toPageError } from "@/lib/utils/api/page-error";
import { processAvailabilityData } from "@/lib/utils/api/processors/process-availability-data";
import { processEventData } from "@/lib/utils/api/processors/process-event-data";
import { safeServerGet } from "@/lib/utils/api/server";
import { constructMetadata } from "@/lib/utils/construct-metadata";

export async function generateMetadata({
  params,
}: EventCodePageProps): Promise<Metadata> {
  const { "event-code": eventCode } = await params;

  const { data: initialEventData } = await getCachedEventDetails(eventCode);

  if (!initialEventData) {
    return constructMetadata(
      "Event Not Found",
      "The event you are looking for could not be found.",
    );
  }

  const { eventName } = processEventData(initialEventData);

  return constructMetadata(
    eventName,
    "View event details and add your availability for this event.",
  );
}

export default async function Page({ params }: EventCodePageProps) {
  const { "event-code": eventCode } = await params;

  const [eventResult, availabilityResult] = await Promise.all([
    getCachedEventDetails(eventCode),
    safeServerGet(
      ROUTES.availability.getAll,
      {
        event_code: eventCode,
      },
      { cache: "no-store" },
    ),
  ]);
  if (eventResult.error) {
    return <ErrorPage {...toPageError(eventResult.error)} />;
  }
  if (availabilityResult.error) {
    return <ErrorPage {...toPageError(availabilityResult.error)} />;
  }

  const { trueCode, eventName, eventRange, timeslots, isCreator } =
    processEventData(eventResult.data);

  const availabilityData = processAvailabilityData(
    availabilityResult.data,
    eventRange.type,
    eventRange.timezone,
  );

  return (
    <>
      <SyncEventCodeUrl urlCode={eventCode} trueCode={trueCode} />
      <ClientPage
        eventData={{
          title: eventName,
          customCode: trueCode,
          eventRange,
          timeslots,
        }}
        initialAvailabilityData={{
          eventType: eventRange.type,
          timezone: eventRange.timezone,
          participants: availabilityData.participants,
          availability: availabilityData.availability,
          currentUser: availabilityData.user_display_name,
          eventCode: trueCode,
          isCreator,
        }}
      />
    </>
  );
}
