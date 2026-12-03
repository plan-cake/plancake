import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";

import { DEFAULT_RANGE_SPECIFIC } from "@/core/event/lib/default-range";
import { expandEventRange } from "@/core/event/lib/expand-event-range";
import { EventInfoReducer } from "@/core/event/reducers/info-reducer";
import {
  EventInformation,
  EventRange,
  EventType,
  Weekday,
} from "@/core/event/types";
import {
  checkDateRange,
  checkTimeRange,
} from "@/features/event/editor/validate-data";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { MESSAGES } from "@/lib/messages";

function createInitialState(initialData?: EventInformation): EventInformation {
  return {
    title: initialData?.title || "",
    customCode: initialData?.customCode || "",
    eventRange: initialData?.eventRange || DEFAULT_RANGE_SPECIFIC,
    originalEventRange: initialData?.originalEventRange,
    timeslots:
      initialData?.timeslots ||
      expandEventRange(initialData?.eventRange || DEFAULT_RANGE_SPECIFIC),
  };
}

export function useEventInfo(initialData?: EventInformation) {
  const [state, dispatch] = useReducer(
    EventInfoReducer,
    initialData,
    createInitialState,
  );

  const {
    errors,
    handleError,
    handleGenericError,
    clearAllErrors,
    batchHandleErrors,
  } = useFormErrors();

  const checkDates = useCallback(
    (dates?: Set<string>) => {
      if (state.eventRange.type === "weekday") {
        handleError("dateRange", "");
        return;
      }

      handleError(
        "dateRange",
        checkDateRange(dates || state.eventRange.dates, state.eventRange.type),
      );
    },
    [handleError, state.eventRange],
  );
  const checkDatesRef = useRef(checkDates);
  useEffect(() => {
    checkDatesRef.current = checkDates;
  }, [checkDates]);
  // Check the date range when the event type changes (e.g. from specific to calendar)
  useEffect(() => {
    checkDatesRef.current();
  }, [state.eventRange.type]);

  // DISPATCHERS (checks input, sets errors if needed)
  const setTitle = useCallback(
    (title: string, lengthError?: boolean): void => {
      handleError(
        "title",
        title === ""
          ? MESSAGES.ERROR_EVENT_NAME_MISSING
          : lengthError
            ? MESSAGES.ERROR_EVENT_NAME_LENGTH
            : "",
      );
      dispatch({ type: "SET_TITLE", payload: title });
    },
    [handleError],
  );

  const setCustomCode = useCallback(
    (code: string, lengthError?: boolean) => {
      handleError(
        "customCode",
        lengthError ? MESSAGES.ERROR_EVENT_CODE_LENGTH : "",
      );
      dispatch({ type: "SET_CUSTOM_CODE", payload: code });
    },
    [handleError],
  );

  const setEventRangeInfo = useCallback((info: EventRange) => {
    dispatch({ type: "SET_RANGE_INFO", payload: info });
  }, []);

  const setEventType = useCallback(
    (type: EventType) => {
      // Clear errors for fields that the new event type doesn't use
      if (type === "calendar") handleError("timeRange", "");
      if (type !== "weekday") handleError("weekdayRange", "");

      dispatch({ type: "SET_RANGE_TYPE", payload: type });
    },
    [handleError],
  );

  const setTimezone = useCallback((tz: string) => {
    dispatch({ type: "SET_TIMEZONE", payload: tz });
  }, []);

  const setStartTime = useCallback(
    (time: string | null) => {
      if (!time || !state.eventRange.timeRange.to) {
        // Don't compare and clear errors if either of the times are missing
        handleError("timeRange", "");
      } else if (checkTimeRange(time, state.eventRange.timeRange.to)) {
        handleError("timeRange", "");
      } else {
        handleError("timeRange", MESSAGES.ERROR_EVENT_TIMES_INVALID);
      }

      dispatch({ type: "SET_START_TIME", payload: time });
    },
    [state.eventRange.timeRange.to, handleError],
  );

  const setEndTime = useCallback(
    (time: string | null) => {
      if (!time || !state.eventRange.timeRange.from) {
        // Don't compare and clear errors if either of the times are missing
        handleError("timeRange", "");
      } else if (checkTimeRange(state.eventRange.timeRange.from, time)) {
        handleError("timeRange", "");
      } else {
        handleError("timeRange", MESSAGES.ERROR_EVENT_TIMES_INVALID);
      }

      dispatch({ type: "SET_END_TIME", payload: time });
    },
    [state.eventRange.timeRange.from, handleError],
  );

  const setDates = useCallback(
    (dates: Set<string>) => {
      dispatch({
        type: "SET_DATE_RANGE",
        payload: dates,
      });
      checkDates(dates);
    },
    [checkDates],
  );

  const setWeekdayRange = useCallback(
    (weekdays: Set<Weekday>) => {
      handleError("weekdayRange", "");
      dispatch({ type: "SET_WEEKDAYS", payload: weekdays });
    },
    [handleError],
  );

  const resetEventInfo = useCallback(() => {
    dispatch({ type: "RESET" });
  }, []);

  return useMemo(
    () => ({
      state,
      setTitle,
      setEventType,
      setCustomCode,
      setEventRangeInfo,
      setTimezone,
      setStartTime,
      setEndTime,
      setDates,
      setWeekdayRange,
      resetEventInfo,
      errors,
      handleError,
      handleGenericError,
      batchHandleErrors,
      clearAllErrors,
    }),
    [
      state,
      setTitle,
      setEventType,
      setCustomCode,
      setEventRangeInfo,
      setTimezone,
      setStartTime,
      setEndTime,
      setDates,
      setWeekdayRange,
      resetEventInfo,
      errors,
      handleError,
      handleGenericError,
      batchHandleErrors,
      clearAllErrors,
    ],
  );
}
