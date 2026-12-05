import { EventRange, EventType } from "@/core/event/types";
import { EventEditorType } from "@/features/event/editor/types";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client-fetch";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ApiErrorResponse } from "@/lib/utils/api/fetch-wrapper";
import { EventCode } from "@/lib/utils/api/types";
import { timeslotToISOString } from "@/lib/utils/date-time-format";

export type EventSubmitData = {
  title: string;
  code: string;
  eventRange: EventRange;
  timeslots: Date[];
};

type EventJsonBody = {
  title: string;
  time_zone: string;
  timeslots: string[];
};

type NewEventJsonBody = EventJsonBody & {
  captcha_token: string;
  custom_code?: string;
};

type EditEventJsonBody = EventJsonBody & {
  event_code: string;
};

export default async function submitEvent(
  data: EventSubmitData,
  type: EventEditorType,
  eventType: EventType,
  captchaToken: string | null,
  refreshCaptcha: () => void,
  onSuccess: (code: string) => void,
  handleError: (field: string, message: string) => void,
): Promise<boolean> {
  let apiRoute;

  if (eventType === "specific") {
    apiRoute = type === "new" ? ROUTES.event.dateCreate : ROUTES.event.dateEdit;
  } else if (eventType === "weekday") {
    apiRoute = type === "new" ? ROUTES.event.weekCreate : ROUTES.event.weekEdit;
  } else {
    apiRoute =
      type === "new" ? ROUTES.event.calendarCreate : ROUTES.event.calendarEdit;
  }

  if (data.timeslots.length === 0) {
    handleError("toast", "No valid timeslots generated for this range.");
    return false;
  }

  const baseBody: EventJsonBody = {
    title: data.title,
    time_zone: data.eventRange.timezone,
    timeslots: data.timeslots.map((d) =>
      timeslotToISOString(d, data.eventRange.timezone, eventType),
    ),
  };

  const payload: NewEventJsonBody | EditEventJsonBody =
    type === "new"
      ? {
          ...baseBody,
          captcha_token: captchaToken!,
          ...(data.code ? { custom_code: data.code } : {}),
        }
      : { ...baseBody, event_code: data.code };

  try {
    const resData = await clientPost(apiRoute, payload);
    if (type === "new") {
      const code = (resData as EventCode).event_code;
      onSuccess(code);
      return true;
    } else {
      onSuccess(data.code);
      return true;
    }
  } catch (e) {
    const error = e as ApiErrorResponse;
    if (error.captchaFailed) {
      // The widget opens its own challenge dialog, which provides a new token
      handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
      return false;
    } else if (error.rateLimited) {
      handleError("rate_limit", error.formattedMessage);
    } else if (error.data.error.custom_code) {
      handleError("customCode", error.data.error.custom_code[0]);
    } else {
      handleError("toast", error.formattedMessage);
    }
    // Tokens are single-use, so get a fresh one for the next attempt
    refreshCaptcha();
    return false;
  }
}
