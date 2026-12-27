import { Metadata } from "next";
import { notFound } from "next/navigation";

import ErrorPage from "@/components/error-page";
import { EventCodePageProps } from "@/features/event/code-page-props";
import SyncEventCodeUrl from "@/features/event/components/sync-event-code-url";
import EventEditor from "@/features/event/editor/editor";
import { getCachedEventDetails } from "@/features/event/editor/fetch-data";
import { toPageError } from "@/lib/utils/api/page-error";
import { processEventData } from "@/lib/utils/api/processors/process-event-data";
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
    `Editing ${eventName}`,
    "Edit dates, times, and details of your Plancake event.",
  );
}

export default async function Page({ params }: EventCodePageProps) {
  const { "event-code": eventCode } = await params;

  if (!eventCode) {
    notFound();
  }

  const eventResult = await getCachedEventDetails(eventCode);
  if (eventResult.error) {
    return <ErrorPage {...toPageError(eventResult.error)} />;
  }
  const { trueCode, eventName, eventRange, timeslots } = processEventData(
    eventResult.data,
  );

  return (
    <>
      <SyncEventCodeUrl urlCode={eventCode} trueCode={trueCode} />
      <EventEditor
        type="edit"
        initialData={{
          title: eventName,
          customCode: trueCode,
          eventRange,
          originalEventRange: eventRange,
          timeslots,
        }}
      />
    </>
  );
}
