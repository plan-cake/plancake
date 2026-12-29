import { ClockIcon } from "lucide-react";

import { useEventContext } from "@/core/event/context";
import TimeSelector from "@/features/event/components/selectors/time";
import EventEditorField from "@/features/event/editor/field";
import FormSelectorField from "@/features/selector/components/selector-field";
import ShortcutTrigger from "@/features/system-feedback/hotkeys/components/shortcut-trigger";

export default function TimeRangeSelection() {
  const { state, errors, setStartTime, setEndTime } = useEventContext();
  const { eventRange } = state;

  return (
    <EventEditorField
      icon={ClockIcon}
      name="Possible Times"
      error={!!errors.timeRange}
    >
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
    </EventEditorField>
  );
}
