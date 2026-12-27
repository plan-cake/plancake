import { Metadata } from "next";
import { notFound } from "next/navigation";

import ClientPage from "@/app/(event)/[event-code]/painting/page-client";
import ErrorPage from "@/components/error-page";
import { EventCodePageProps } from "@/features/event/code-page-props";
import SyncEventCodeUrl from "@/features/event/components/sync-event-code-url";
import { getCachedEventDetails } from "@/features/event/editor/fetch-data";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ERROR_CODES } from "@/lib/utils/api/errors";
import { toPageError } from "@/lib/utils/api/page-error";
import { processEventData } from "@/lib/utils/api/processors/process-event-data";
import { safeServerGet } from "@/lib/utils/api/server";
import { constructMetadata } from "@/lib/utils/construct-metadata";
import { getSession } from "@/lib/utils/get-session";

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
    "Add your availability for this event and let others know when you're free!",
  );
}

export default async function Page({ params }: EventCodePageProps) {
  const { "event-code": eventCode } = await params;

  if (!eventCode) {
    notFound();
  }

  const session = await getSession();
  const [eventResult, availabilityResult] = await Promise.all([
    getCachedEventDetails(eventCode),
    safeServerGet(
      ROUTES.availability.getSelf,
      {
        event_code: eventCode,
      },
      { cache: "no-store" },
    ),
  ]);
  if (eventResult.error) {
    return <ErrorPage {...toPageError(eventResult.error)} />;
  }
  // `not_participant` just means the user hasn't added availability yet
  const availabilityError = availabilityResult.error;
  if (
    availabilityError &&
    !availabilityError.hasCode(ERROR_CODES.NOT_PARTICIPANT)
  ) {
    return <ErrorPage {...toPageError(availabilityError)} />;
  }
  const { trueCode, eventName, eventRange, timeslots } = processEventData(
    eventResult.data,
  );

  return (
    <>
      <SyncEventCodeUrl urlCode={eventCode} trueCode={trueCode} />
      <ClientPage
        session={session}
        eventCode={trueCode}
        eventName={eventName}
        eventRange={eventRange}
        timeslots={timeslots}
        initialData={availabilityResult.data}
      />
    </>
  );
}
