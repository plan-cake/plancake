import { parseISO } from "date-fns";
import { CalendarRangeIcon, CalendarsIcon } from "lucide-react";

import { useEventContext } from "@/core/event/context";
import {
  CalendarRange,
  SpecificDateRange,
  Weekday,
  WeekdayRange,
} from "@/core/event/types";
import { DateRangeProps } from "@/features/event/editor/dates/date-range/date-range-props";
import DateRangeDrawer from "@/features/event/editor/dates/date-range/drawer";
import DateRangePopover from "@/features/event/editor/dates/date-range/popover";
import WeekdayRangeDrawer from "@/features/event/editor/dates/weekday-range/drawer";
import WeekdayRangePopover from "@/features/event/editor/dates/weekday-range/popover";
import EventTypeSelect from "@/features/event/editor/event-type-select";
import EventEditorField from "@/features/event/editor/field";
import ShortcutTrigger from "@/features/system-feedback/hotkeys/components/shortcut-trigger";
import useCheckMobile from "@/lib/hooks/use-check-mobile";

export default function DateRangeSelection({
  editing = false,
}: DateRangeProps) {
  const { state, errors } = useEventContext();
  const { eventRange, originalEventRange } = state;

  const rangeType = eventRange?.type ?? "specific";

  return (
    <div className="contents">
      <EventEditorField icon={CalendarsIcon} name="Event Type">
        <ShortcutTrigger
          hotkey="t"
          selector="#event-type-select"
          tooltipSide="right"
          disabled={editing}
        >
          <EventTypeSelect id="event-type-select" disabled={editing} />
        </ShortcutTrigger>
      </EventEditorField>

      <EventEditorField
        icon={CalendarRangeIcon}
        name={rangeType === "weekday" ? "Possible Days" : "Possible Dates"}
        error={!!errors.dateRange || !!errors.weekdayRange}
      >
        <ShortcutTrigger hotkey="d" tooltipSide="right">
          {eventRange?.type === "weekday" ? (
            <WeekdayPicker weekdays={(eventRange as WeekdayRange).weekdays} />
          ) : (
            <DatePicker
              eventRange={eventRange}
              editing={editing}
              originalEventRange={originalEventRange as SpecificDateRange}
            />
          )}
        </ShortcutTrigger>
      </EventEditorField>
    </div>
  );
}

function DatePicker({
  eventRange,
  editing = false,
  originalEventRange,
}: {
  eventRange: SpecificDateRange | CalendarRange;
  editing?: boolean;
  originalEventRange?: SpecificDateRange;
}) {
  const isMobile = useCheckMobile();

  const earliestDate =
    editing && originalEventRange?.dates.size
      ? parseISO(
          Array.from(originalEventRange.dates).reduce((min, cur) =>
            cur < min ? cur : min,
          ),
        )
      : undefined;

  if (isMobile) {
    return (
      <DateRangeDrawer earliestDate={earliestDate} dates={eventRange.dates} />
    );
  } else {
    return (
      <DateRangePopover earliestDate={earliestDate} dates={eventRange.dates} />
    );
  }
}

function WeekdayPicker({ weekdays }: { weekdays: Set<Weekday> }) {
  const isMobile = useCheckMobile();

  if (isMobile) {
    return <WeekdayRangeDrawer weekdays={weekdays} />;
  } else {
    return <WeekdayRangePopover weekdays={weekdays} />;
  }
}
