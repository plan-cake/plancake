"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { parseISO } from "date-fns";
import { Columns3Icon, GlobeIcon } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";

import Checkbox from "@/components/checkbox";
import MobileFooterIsland from "@/components/mobile-footer-island";
import TextInputField from "@/components/text-input-field";
import { useAvailability } from "@/core/availability/use-availability";
import { EventRange } from "@/core/event/types";
import ActionButton from "@/features/button/components/action";
import CaptchaWidget from "@/features/captcha/components/widget";
import { useCaptcha } from "@/features/captcha/use-captcha";
import { MAX_DISPLAY_NAME_LENGTH } from "@/features/event/availability/constants";
import { validateAvailabilityData } from "@/features/event/availability/validate-data";
import GridPageDaysSelector from "@/features/event/components/selectors/grid-page-days";
import TimeZoneSelector from "@/features/event/components/selectors/timezone";
import CalendarGrid from "@/features/event/grid/calendar/grid";
import { GRID_ID_SELECTOR } from "@/features/event/grid/constants";
import DateTimeGrid from "@/features/event/grid/date-time/grid";
import useGridPageDays from "@/features/event/grid/date-time/lib/use-page-days";
import HeaderSpacer from "@/features/header/components/header-spacer";
import { useHeader } from "@/features/header/context";
import {
  ConfirmationDialog,
  RateLimitBanner,
  useToast,
} from "@/features/system-feedback";
import ShortcutTrigger from "@/features/system-feedback/hotkeys/components/shortcut-trigger";
import { useFormErrors } from "@/lib/hooks/use-form-errors";
import { useViewTransition } from "@/lib/hooks/use-view-transition";
import { MESSAGES } from "@/lib/messages";
import { clientPost } from "@/lib/utils/api/client";
import { ROUTES } from "@/lib/utils/api/endpoints";
import { ERROR_CODES, toApiError } from "@/lib/utils/api/errors";
import { SelfAvailability } from "@/lib/utils/api/types";
import { cn } from "@/lib/utils/classname";
import {
  getDatesFromTimeslots,
  timeslotToISOString,
} from "@/lib/utils/date-time-format";
import type { Session } from "@/lib/utils/get-session";

export default function ClientPage({
  session,
  eventCode,
  eventName,
  eventRange,
  timeslots,
  initialData,
}: {
  session: Session;
  eventCode: string;
  eventName: string;
  eventRange: EventRange;
  timeslots: Date[];
  initialData: SelfAvailability | null;
}) {
  const { setUseLoginCallback } = useHeader();

  useEffect(() => {
    setUseLoginCallback(true);
    return () => {
      setUseLoginCallback(false);
    };
  }, [setUseLoginCallback]);

  const Grid = eventRange.type === "calendar" ? CalendarGrid : DateTimeGrid;

  const doViewTransition = useViewTransition();

  // AVAILABILITY STATE
  const { state, setDisplayName, setTimeZone, toggleSlot } = useAvailability(
    initialData,
    eventRange.type,
    eventRange.timezone,
  );
  const { displayName, timeZone, userAvailability } = state;

  // GRID PAGE DAYS
  const { gridPageDays, gridPageDaysOptions, setGridPageDays } =
    useGridPageDays();
  const showGridPageDaysSelector = useMemo(
    () =>
      getDatesFromTimeslots(timeslots, timeZone, eventRange.type).size >
      Math.min(...gridPageDaysOptions),
    [timeslots, timeZone, eventRange.type, gridPageDaysOptions],
  );

  // TOASTS AND ERROR STATES
  const { addToast } = useToast();
  const { errors, handleError, clearAllErrors } = useFormErrors();

  // CAPTCHA STATES
  const captcha = useCaptcha({ errors, handleError });

  // VISITED LAST PAGE STATE
  const [visitedLastPage, setVisitedLastPage] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const dialogResolver = useRef<((confirmed: boolean) => void) | null>(null);

  // useEffect(() => {
  //   /**
  //    * Uses a custom media query instead of the useCheckMobile hook because
  //    * this effect should run immediately on mount before rendering anything.
  //    * If we used a hook, there would be a render cycle where the tip
  //    * shows up on mobile before disappearing quickly.
  //    */
  //   const isMobileView = window.matchMedia("(max-width: 768px)").matches;
  //   if (isMobileView) return;

  //   const toastId = addToast(
  //     "info",
  //     "Click once and hold shift to select multiple slots without dragging. Works well if you're on a trackpad!",
  //     {
  //       title: "SHIFT TIP",
  //       isPersistent: true,
  //       localStorageKey: "shift-tip-dismissed",
  //     },
  //   );

  //   return () => removeToast(toastId);
  // }, [addToast, removeToast]);

  // FORM VALIDATION
  const invalidForm = useMemo(() => {
    const hasName = displayName && displayName.trim();
    const hasAvailability = userAvailability && userAvailability.size > 0;

    return captcha.error
      ? captcha.error
      : !hasName
        ? !hasAvailability
          ? "Please fill out your name and availability."
          : "Please fill out your name."
        : Object.keys(errors).length
          ? MESSAGES.FORM_HAS_ERRORS
          : !hasAvailability
            ? "Please select your availability on the grid."
            : undefined;
  }, [captcha.error, displayName, userAvailability, errors]);

  const checkNameAvailability = useDebouncedCallback(async (displayName) => {
    try {
      await clientPost(ROUTES.availability.checkDisplayName, {
        event_code: eventCode,
        display_name: displayName,
      });
    } catch (e) {
      const error = toApiError(e);
      if (error.hasCode(ERROR_CODES.NAME_TAKEN)) {
        handleError("displayName", MESSAGES.ERROR_NAME_TAKEN);
      } else if (error.fieldError("display_name")) {
        handleError("displayName", error.fieldError("display_name")!);
      } else {
        addToast("error", error.formattedMessage);
      }
    }
  }, 300);

  const handleNameChange = (value: string) => {
    setDisplayName(value);
    if (value.trim() === "") {
      checkNameAvailability.cancel();
      handleError("displayName", MESSAGES.ERROR_NAME_MISSING);
    } else if (value.length > MAX_DISPLAY_NAME_LENGTH) {
      checkNameAvailability.cancel();
      handleError("displayName", MESSAGES.ERROR_NAME_LENGTH);
    } else {
      handleError("displayName", "");
      checkNameAvailability(value);
    }
  };

  // DEFAULT NAME SETTING
  const [saveDefaultName, setSaveDefaultName] = useState(false);

  // DEFAULT NAME APPLICATION
  // If editing, don't try to autofill the name
  const nameInitialized = useRef(!!initialData);
  useEffect(() => {
    // If the name is already initialized (either by user input or because we're
    // editing), or if the user is not logged in, don't try to autofill the name
    if (nameInitialized.current || !session.isLoggedIn) return;

    // If the user doesn't have a default name, mark the name as initialized to
    // avoid trying to autofill on every render
    if (!session.user.defaultName) {
      nameInitialized.current = true;
      return;
    }

    // If the user has a default name, use it to autofill the name field
    const newName = session.user.defaultName;
    setDisplayName(newName);
    checkNameAvailability(newName);
    addToast("success", MESSAGES.INFO_NAME_AUTOFILLED, {
      title: "NAME AUTOFILLED",
    });
    nameInitialized.current = true;
  }, [session, setDisplayName, addToast, checkNameAvailability]);

  // SUBMIT AVAILABILITY
  const handleSubmitAvailability = async () => {
    clearAllErrors(); // reset errors

    const validationErrors = await validateAvailabilityData(state);
    if (Object.keys(validationErrors).length > 0) {
      for (const [field, message] of Object.entries(validationErrors)) {
        handleError(field, message);
        addToast("error", message);
      }
      return false;
    }

    // Check if the user visited all pages
    // Only check if they are NOT editing
    if (!initialData && !visitedLastPage) {
      setConfirmationOpen(true);
      const userConfirmed = await new Promise<boolean>((resolve) => {
        dialogResolver.current = resolve;
      });
      if (!userConfirmed) {
        return false;
      }
    }

    const captchaToken = captcha.requireToken();
    if (!captchaToken) return false;

    // Save the default name if checkbox checked
    if (saveDefaultName) {
      if (session.isLoggedIn) {
        try {
          await clientPost(ROUTES.account.setDefaultName, {
            display_name: displayName,
          });
          addToast("success", MESSAGES.SUCCESS_DEFAULT_NAME_SAVED);
        } catch (e) {
          const error = toApiError(e);
          addToast("error", error.formattedMessage);
          return false;
        }
      } else {
        addToast("error", MESSAGES.ERROR_GENERIC);
        return false;
      }
    }

    console.log(userAvailability);

    const payload_availability = Array.from(userAvailability).map((iso) => {
      if (eventRange.type === "calendar") {
        return iso;
      }
      const date = parseISO(iso);
      if (eventRange.type === "weekday") {
        return timeslotToISOString(date, eventRange.timezone, eventRange.type);
      } else {
        return timeslotToISOString(date, timeZone, eventRange.type);
      }
    });

    console.log(payload_availability);

    const payload = {
      event_code: eventCode,
      display_name: displayName,
      availability: payload_availability,
      time_zone: timeZone,
      captcha_token: captchaToken,
    };

    try {
      await clientPost(ROUTES.availability.add, payload);
      doViewTransition(`/${eventCode}`, GRID_ID_SELECTOR);
      return true;
    } catch (e) {
      const error = toApiError(e);
      if (error.hasCode(ERROR_CODES.CAPTCHA_FAILED)) {
        // The widget opens its own challenge dialog, which provides a new token
        handleError("captcha", MESSAGES.ERROR_CAPTCHA_FAILED);
        return false;
      } else if (error.status === 429) {
        handleError(
          "rate_limit",
          error.formattedMessage || MESSAGES.ERROR_RATE_LIMIT,
        );
      } else {
        addToast("error", error.formattedMessage);
      }
      // Tokens are single-use, so get a fresh one for the next attempt
      captcha.refresh();
      return false;
    }
  };

  // BUTTONS
  const cancelButton = (desktop: boolean) => (
    <ActionButton
      buttonStyle="transparent"
      label={initialData?.display_name ? "Cancel Edits" : "Cancel"}
      onClick={() => doViewTransition(`/${eventCode}`, GRID_ID_SELECTOR)}
      hotkey={desktop ? { keys: "c", type: "shortcut" } : undefined}
      loadOnSuccess
    />
  );
  const submitButton = (desktop: boolean) => (
    <ActionButton
      buttonStyle="primary"
      label={
        initialData?.display_name
          ? "Update Availability"
          : "Submit Availability"
      }
      tooltip={desktop && invalidForm ? invalidForm : undefined}
      onClick={handleSubmitAvailability}
      disabled={(desktop && !!invalidForm) || captcha.initError}
      loadOnSuccess
      hotkey={desktop ? { keys: "mod+enter" } : undefined}
    />
  );

  const displaySettings = (desktop: boolean) =>
    eventRange.type !== "calendar" && (
      <div
        className={cn(
          "bg-panel flex-col gap-2 rounded-3xl p-6 text-sm",
          desktop ? "hidden md:flex" : "flex md:hidden",
        )}
      >
        {showGridPageDaysSelector && (
          <div>
            <div className="flex items-center gap-1">
              <Columns3Icon className="h-3.5 w-3.5" />
              <p>Days per page</p>
            </div>
            <GridPageDaysSelector
              id={"grid-page-days-selector-" + (desktop ? "desktop" : "mobile")}
              value={gridPageDays}
              options={gridPageDaysOptions}
              onChange={setGridPageDays}
              useShortcut={desktop}
            />
          </div>
        )}
        <div>
          <div className="flex items-center gap-1">
            <GlobeIcon className="h-3.5 w-3.5" />
            Displaying event in
          </div>
          <TimeZoneSelector
            id={"timezone-select-" + (desktop ? "desktop" : "mobile")}
            value={timeZone}
            onChange={setTimeZone}
            useShortcut={desktop}
          />
        </div>
      </div>
    );

  return (
    <div className="flex flex-col space-y-4 pl-6 pr-6 md:h-screen">
      <HeaderSpacer />

      {/* Rate Limit Error */}
      {errors.rate_limit && (
        <RateLimitBanner>{errors.rate_limit}</RateLimitBanner>
      )}

      {/* CAPTCHA + Error */}
      <CaptchaWidget key={captcha.key} {...captcha.widgetProps} />

      {/* Header and Button Row */}
      <div className="flex w-full flex-wrap justify-between md:flex-row">
        <h1 className="text-2xl font-bold">{eventName}</h1>
        <div className="hidden items-center gap-2 md:flex">
          {cancelButton(true)}
          {submitButton(true)}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex min-h-0 flex-1 flex-col gap-x-4 md:mb-0 md:flex-row">
        {/* Left Panel */}
        <div className="hidden w-80 shrink-0 space-y-4 md:block">
          <DisplayNameInput
            errors={errors}
            useShortcut={true}
            session={session}
            displayName={displayName}
            handleNameChange={handleNameChange}
            saveDefaultName={saveDefaultName}
            setSaveDefaultName={setSaveDefaultName}
          />

          {displaySettings(true)}
        </div>

        {/* Right Panel */}
        <Grid
          mode="paint"
          eventType={eventRange.type}
          timezone={timeZone}
          backgroundColor="background"
          onToggleSlot={toggleSlot}
          userAvailability={userAvailability}
          timeslots={timeslots}
          onPageUpdate={(index, pages) => {
            if (index >= pages - 1) {
              setVisitedLastPage(true);
            }
          }}
          pageDays={gridPageDays}
        />

        {displaySettings(false)}
      </div>

      {/* This z-index is necessary to avoid the time column overlapping */}
      <div className="z-10">
        <MobileFooterIsland
          leftButtons={[cancelButton(false)]}
          rightButtons={[submitButton(false)]}
          viewTransitionName="painting-island"
        >
          <div className="mx-3 -mt-2">
            <DisplayNameInput
              errors={errors}
              useShortcut={false}
              session={session}
              displayName={displayName}
              handleNameChange={handleNameChange}
              saveDefaultName={saveDefaultName}
              setSaveDefaultName={setSaveDefaultName}
            />
          </div>
        </MobileFooterIsland>
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 right-0 top-[100vh] w-screen md:hidden"
          style={{
            viewTransitionName: "results-drawer",
          }}
        />
      </div>

      <ConfirmationDialog
        type="info"
        autoClose={true}
        title="Heads up!"
        description="You haven't viewed all the grid pages. Are you sure you want to submit?"
        open={confirmationOpen}
        onOpenChange={(open) => {
          setConfirmationOpen(open);
          if (!open) {
            // Delay close trigger to allow onConfirm to execute first if confirm was clicked
            setTimeout(() => {
              if (dialogResolver.current) {
                dialogResolver.current(false);
                dialogResolver.current = null;
              }
            }, 0);
          }
        }}
        onConfirm={async () => {
          if (dialogResolver.current) {
            dialogResolver.current(true);
            dialogResolver.current = null;
          }
          return true;
        }}
      />
    </div>
  );
}

function DisplayNameInput({
  errors,
  useShortcut,
  session,
  displayName,
  handleNameChange,
  saveDefaultName,
  setSaveDefaultName,
}: {
  errors: Record<string, string>;
  useShortcut: boolean;
  session: Session;
  displayName: string;
  handleNameChange: (name: string) => void;
  saveDefaultName: boolean;
  setSaveDefaultName: (save: boolean) => void;
}) {
  const displayNameField = (
    <TextInputField
      id="displayName"
      type="text"
      label="Display name"
      style="inline"
      value={displayName}
      onChange={handleNameChange}
      placeholder="add your name"
      error={errors.displayName}
      maxLength={{
        length: MAX_DISPLAY_NAME_LENGTH,
        error: MESSAGES.ERROR_NAME_LENGTH,
      }}
    />
  );

  return (
    <div className="h-fit w-full shrink-0 space-y-4 overflow-y-auto md:w-80">
      <div className="space-y-2">
        <div className="w-fit">
          Hi,{" "}
          {useShortcut ? (
            <ShortcutTrigger
              hotkey="n"
              selector="#displayName"
              tooltipSide="right"
              className="inline w-fit"
            >
              <div className="inline">{displayNameField}</div>
            </ShortcutTrigger>
          ) : (
            displayNameField
          )}
          <br />
          add your availabilities here
        </div>
        {session.isLoggedIn && !session.user.defaultName && (
          <div className="text-foreground/75">
            <Checkbox
              label="Save as nickname for autofill"
              checked={saveDefaultName}
              onChange={(checked) => setSaveDefaultName(checked)}
            ></Checkbox>
          </div>
        )}
      </div>
    </div>
  );
}
