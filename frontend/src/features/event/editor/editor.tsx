"use client";

import { memo, useMemo, useState } from "react";

import { ClockIcon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import Captcha from "@/components/captcha";
import MobileFooterIsland from "@/components/mobile-footer-island";
import SegmentedControl from "@/components/segmented-control";
import TextInputField from "@/components/text-input-field";
import { EventProvider, useEventContext } from "@/core/event/context";
import checkUnselectedRange from "@/core/event/lib/unselected-range";
import { EventInformation } from "@/core/event/types";
import ActionButton from "@/features/button/components/action";
import LinkButton from "@/features/button/components/link";
import GridPageDaysSelector from "@/features/event/components/selectors/grid-page-days";
import TimeSelector from "@/features/event/components/selectors/time";
import AdvancedOptions from "@/features/event/editor/advanced-options/advanced-options";
import { MAX_TITLE_LENGTH } from "@/features/event/editor/constants";
import DateRangeSelection from "@/features/event/editor/dates/date-selector";
import { EventEditorType } from "@/features/event/editor/types";
import { validateEventData } from "@/features/event/editor/validate-data";
import CalendarGrid from "@/features/event/grid/calendar/grid";
import DateTimeGrid from "@/features/event/grid/date-time/grid";
import useGridPageDays from "@/features/event/grid/date-time/lib/use-page-days";
import HeaderSpacer from "@/features/header/components/header-spacer";
import FormSelectorField from "@/features/selector/components/selector-field";
import { RateLimitBanner } from "@/features/system-feedback";
import ShortcutTrigger from "@/features/system-feedback/hotkeys/components/shortcut-trigger";
import useCheckMobile from "@/lib/hooks/use-check-mobile";
import { MESSAGES } from "@/lib/messages";
import submitEvent from "@/lib/utils/api/submit-event";
import { cn } from "@/lib/utils/classname";
import { getDatesFromTimeslots } from "@/lib/utils/date-time-format";

type EventEditorProps = {
  type: EventEditorType;
  initialData?: EventInformation;
};

type SegmentedControlOption = "details" | "preview";

const MemoizedDateTimeGrid = memo(DateTimeGrid);
const MemoizedCalendarGrid = memo(CalendarGrid);

export default function EventEditor({ type, initialData }: EventEditorProps) {
  return (
    <EventProvider initialData={initialData}>
      <EventEditorContent type={type} initialData={initialData} />
    </EventProvider>
  );
}

function EventEditorContent({ type, initialData }: EventEditorProps) {
  const {
    state,
    setTitle,
    errors,
    handleError,
    clearAllErrors,
    handleGenericError,
    batchHandleErrors,
    setStartTime,
    setEndTime,
  } = useEventContext();
  const { title, customCode, eventRange, timeslots } = state;
  const { gridPageDays, gridPageDaysOptions, setGridPageDays } =
    useGridPageDays();
  const showGridPageDaysSelector = useMemo(() => {
    return (
      eventRange.type !== "calendar" &&
      getDatesFromTimeslots(timeslots, eventRange.timezone, eventRange.type)
        .size > Math.min(...gridPageDaysOptions)
    );
  }, [timeslots, eventRange.timezone, eventRange.type, gridPageDaysOptions]);
  const [gridDisplayed, setGridDisplayed] = useState(false);
  const router = useRouter();
  const isMobile = useCheckMobile();

  const Grid =
    eventRange.type === "calendar"
      ? MemoizedCalendarGrid
      : MemoizedDateTimeGrid;

  // CAPTCHA STATES
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaInitError, setCaptchaInitError] = useState(false);

  const [mobileTab, setMobileTab] = useState<SegmentedControlOption>("details");

  // CHECK FIELDS
  const invalidForm = useMemo(() => {
    if (captchaInitError) {
      return MESSAGES.ERROR_CAPTCHA_BLOCKED;
    }

    const sameSet = <T,>(a: Set<T>, b: Set<T>) =>
      a.size === b.size && [...a].every((item) => b.has(item));

    let eventNotEdited = false;
    if (type === "edit" && initialData && initialData.originalEventRange) {
      const original = initialData.originalEventRange;
      const sameTitle = title.trim() === initialData.title.trim();
      const sameTimeRange =
        eventRange.timeRange.from === original.timeRange.from &&
        eventRange.timeRange.to === original.timeRange.to &&
        eventRange.timezone === original.timezone;

      const sameDays =
        eventRange.type === "weekday" && original.type === "weekday"
          ? sameSet(eventRange.weekdays, original.weekdays)
          : eventRange.type !== "weekday" &&
            original.type !== "weekday" &&
            eventRange.type === original.type &&
            sameSet(eventRange.dates, original.dates);

      eventNotEdited = sameTitle && sameTimeRange && sameDays;
    }

    const missingDays =
      eventRange.type === "weekday"
        ? eventRange.weekdays.size === 0
        : eventRange.dates.size === 0;
    const missingTimes =
      eventRange.type !== "calendar" &&
      (!eventRange.timeRange.from || !eventRange.timeRange.to);

    return !title || !title.trim() || missingDays || missingTimes
      ? MESSAGES.FORM_NOT_FILLED
      : eventNotEdited
        ? "Please make changes to update the event."
        : Object.keys(errors).length || title.length > MAX_TITLE_LENGTH
          ? MESSAGES.FORM_HAS_ERRORS
          : undefined;
  }, [captchaInitError, title, eventRange, type, initialData, errors]);

  // SUBMIT EVENT INFO
  const submitEventInfo = async () => {
    clearAllErrors();

    try {
      const validationErrors = await validateEventData(type, state);

      if (Object.keys(validationErrors).length > 0) {
        batchHandleErrors(validationErrors);
        return false;
      }

      if (type == "new" && !captchaToken) {
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
        return false;
      }

      const success = await submitEvent(
        { title, code: customCode, eventRange, timeslots },
        type,
        eventRange.type,
        captchaToken,
        (code: string) => router.push(`/${code}`),
        handleError,
      );

      return success;
    } catch (error) {
      console.error("Submission failed:", error);
      handleGenericError();
      return false;
    }
  };

  // REUSED COMPONENTS
  const cancelButton = (desktop: boolean) => (
    <LinkButton
      buttonStyle="transparent"
      label="Cancel Edits"
      href={`/${initialData?.customCode}`}
      hotkey={desktop ? { keys: "c", type: "shortcut" } : undefined}
    />
  );

  const submitButton = (desktop: boolean) => (
    <ActionButton
      buttonStyle="primary"
      label={type === "edit" ? "Update Event" : "Create Event"}
      tooltip={desktop && invalidForm ? invalidForm : undefined}
      onClick={submitEventInfo}
      disabled={(desktop && !!invalidForm) || captchaInitError}
      loadOnSuccess
      hotkey={desktop ? { keys: "mod+enter" } : undefined}
    />
  );
  const grid = (
    <Grid
      mode="preview"
      eventType={eventRange.type}
      backgroundColor={isMobile ? "background" : "panel"}
      unselectedRange={checkUnselectedRange(eventRange)}
      timezone={eventRange.timezone}
      timeslots={timeslots}
      pageDays={gridPageDays}
      setGridDisplayed={setGridDisplayed}
    />
  );

  const previewText = (
    <p className="opacity-75">
      This is a preview!{" "}
      {type === "edit"
        ? "Manage availability from the results page."
        : "You'll add your availability later."}
    </p>
  );

  return (
    <div className="flex min-h-dvh flex-col gap-4 px-6">
      <HeaderSpacer />

      {/* Rate Limit Error */}
      {errors.rate_limit && (
        <RateLimitBanner>{errors.rate_limit}</RateLimitBanner>
      )}

      {type === "new" && (
        <Captcha
          backendVerificationFailed={!!errors.captcha}
          onTokenChange={setCaptchaToken}
          onClearBackendError={() => handleError("captcha", "")}
          onInitError={() => setCaptchaInitError(true)}
        />
      )}

      <div
        className={cn(
          "grid grid-cols-1 gap-2",
          "md:grow md:grid-cols-[auto_1fr] md:grid-rows-[auto_auto_1fr]",
        )}
      >
        <div className="col-span-full flex items-start justify-between">
          <div className="w-full md:w-1/2">
            <ShortcutTrigger
              hotkey="n"
              selector="#event-name"
              tooltipSide="right"
            >
              <TextInputField
                id={"event-name"}
                type="text"
                label="Event Name"
                value={title}
                onChange={setTitle}
                error={errors.title || errors.api}
                className="text-2xl font-semibold"
                maxLength={{
                  length: MAX_TITLE_LENGTH,
                  error: MESSAGES.ERROR_EVENT_NAME_LENGTH,
                }}
              />
            </ShortcutTrigger>
          </div>
          <div className="hidden gap-2 md:flex">
            {type === "edit" && cancelButton(true)}
            {submitButton(true)}
          </div>
        </div>

        <div
          className={
            // Hide everything but the title on the mobile preview tab
            mobileTab === "details" ? "contents" : "hidden md:contents"
          }
        >
          <DateRangeSelection editing={type === "edit"} />

          <div className="flex flex-col gap-2">
            {eventRange.type !== "calendar" && (
              <div className="flex flex-col gap-1">
                <div
                  className={cn(
                    "flex items-center gap-2 font-bold",
                    errors.timeRange && "text-error",
                  )}
                >
                  <ClockIcon className="h-4 w-4" strokeWidth={2} />
                  Possible Times
                  {errors.timeRange && (
                    <TriangleAlertIcon className="h-4 w-4" strokeWidth={2} />
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <FormSelectorField label="FROM" htmlFor="from-time-dropdown">
                    <ShortcutTrigger
                      hotkey="s"
                      selector="#from-time-dropdown"
                      tooltipSide="right"
                    >
                      <TimeSelector
                        id="from-time-dropdown"
                        value={eventRange.timeRange.from}
                        onChange={setStartTime}
                        placeholder="Start Time"
                        dialogTitle="Select Start Time"
                      />
                    </ShortcutTrigger>
                  </FormSelectorField>

                  <FormSelectorField label="UNTIL" htmlFor="to-time-dropdown">
                    <ShortcutTrigger
                      hotkey="e"
                      selector="#to-time-dropdown"
                      tooltipSide="right"
                    >
                      <TimeSelector
                        id="to-time-dropdown"
                        value={eventRange.timeRange.to}
                        onChange={setEndTime}
                        placeholder="End Time"
                        dialogTitle="Select End Time"
                      />
                    </ShortcutTrigger>
                  </FormSelectorField>
                </div>
              </div>
            )}

            <div className="pt-2 md:mt-auto">
              <AdvancedOptions isEditing={type === "edit"} errors={errors} />
            </div>
          </div>
        </div>

        <div className="relative hidden md:block">
          <div className="bg-panel absolute inset-0 flex flex-col justify-between gap-2 rounded-3xl px-2 py-4">
            <div className="min-h-0 flex-1 px-2">{grid}</div>
            {gridDisplayed && (
              <div className="flex items-center justify-between pl-4 pr-2 text-sm">
                {previewText}
                {showGridPageDaysSelector && (
                  <div className="flex flex-none items-center gap-2">
                    <p className="opacity-75">Days per page:</p>
                    <GridPageDaysSelector
                      id="grid-page-days-selector-desktop"
                      value={gridPageDays}
                      options={gridPageDaysOptions}
                      onChange={setGridPageDays}
                      useShortcut={false}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className={cn(
          "flex-col gap-4 md:hidden",
          mobileTab === "details" ? "hidden" : "flex",
        )}
      >
        {grid}
        {gridDisplayed && (
          <div className="bg-panel flex flex-col gap-2 rounded-3xl p-6 text-sm">
            {previewText}
            {showGridPageDaysSelector && (
              <div>
                <p>Days per page</p>
                <GridPageDaysSelector
                  id="grid-page-days-selector-mobile"
                  value={gridPageDays}
                  options={gridPageDaysOptions}
                  onChange={setGridPageDays}
                  useShortcut={false}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* This z-index is necessary to avoid the time column overlapping */}
      <div className="z-10">
        <MobileFooterIsland
          leftButtons={type === "edit" ? [cancelButton(false)] : undefined}
          rightButtons={[submitButton(false)]}
        >
          <SegmentedControl
            value={mobileTab}
            onChange={setMobileTab}
            options={[
              { label: "Event Details", value: "details" },
              { label: "Grid Preview", value: "preview" },
            ]}
            hidePadding
          />
        </MobileFooterIsland>
      </div>
    </div>
  );
}
