import { MouseEvent, useEffect, useMemo, useRef, useState } from "react";

import {
  CalendarRangeIcon,
  ClockIcon,
  PencilIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { EventType } from "@/core/event/types";
import DateRangeRow from "@/features/dashboard/components/date-range-row";
import ParticipantRow from "@/features/dashboard/components/participant-row";
import DashboardShareButton from "@/features/dashboard/components/share-button";
import WeekdayRow from "@/features/dashboard/components/weekday-row";
import Tooltip from "@/features/system-feedback/tooltip/base";
import useCheckMobile from "@/lib/hooks/use-check-mobile";
import { cn } from "@/lib/utils/classname";
import {
  formatTimeRange,
  getTimezoneDetails,
} from "@/lib/utils/date-time-format";

export type DashboardEventProps = {
  myEvent: boolean;
  code: string;
  title: string;
  type: EventType;
  participants: string[];
  startTime: string;
  endTime: string;
  dates: string[];
  timezone: string;
  onDelete?: () => void;
};

export default function DashboardEvent({
  myEvent = false,
  code,
  title,
  type,
  participants,
  timezone,
  onDelete,
  ...dateTimeProps
}: DashboardEventProps) {
  const router = useRouter();
  const isMobile = useCheckMobile();

  function handleDelete(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault(); // prevent the link behind it triggering
    if (onDelete) onDelete();
  }

  function navigateToEdit(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault(); // prevent the link behind it triggering
    router.push(`/${code}/edit`);
  }

  // Memoized local date details
  const dateDetails = useMemo(() => {
    // Calendar event dates aren't converted
    if (type === "calendar") {
      return {
        startDate: dateTimeProps.dates[0],
        endDate: dateTimeProps.dates[dateTimeProps.dates.length - 1],
        startTime: "",
        endTime: "",
        weekdays: new Set<number>(),
      };
    }

    // Extract the dates from the start time on each day
    // Dates and times are in the event's timezone
    const weekdays = new Set<number>();
    let localStartDate = null;
    let localEndDate = null;
    for (const singleDate of dateTimeProps.dates) {
      // Convert the single date to the local timezone from the event timezone
      const { date, weekday } = getTimezoneDetails({
        time: dateTimeProps.startTime,
        date: singleDate,
        fromTZ: timezone,
        toTZ: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      weekdays.add(weekday);
      if (!localStartDate || date < localStartDate) localStartDate = date;
      if (!localEndDate || date > localEndDate) localEndDate = date;
    }

    // Convert the times using the first date in the event's timezone
    const startTime = getTimezoneDetails({
      time: dateTimeProps.startTime,
      date: dateTimeProps.dates[0],
      fromTZ: timezone,
    }).time;
    const endTime = getTimezoneDetails({
      time: dateTimeProps.endTime,
      date: dateTimeProps.dates[0],
      fromTZ: timezone,
    }).time;

    return {
      startDate: localStartDate!,
      endDate: localEndDate!,
      startTime,
      endTime,
      weekdays,
    };
  }, [
    type,
    dateTimeProps.dates,
    dateTimeProps.startTime,
    dateTimeProps.endTime,
    timezone,
  ]);

  // Dynamic participant icon count based on event width
  const participantRowRef = useRef<HTMLDivElement>(null);
  const [numIcons, setNumIcons] = useState(8);
  useEffect(() => {
    if (!participantRowRef.current) return;

    const observer = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      const entry = entries[0];
      const width = entry.contentRect.width;
      // Each icon is 24px wide with a -4px overlap, except for the first
      // We also subtract an extra 16 px just for padding in case the "+N" is big
      const calculated = Math.floor((width - 4 - 16) / 20);
      setNumIcons(Math.max(1, calculated)); // always show at least 1 icon
    });

    observer.observe(participantRowRef.current);

    return () => observer.disconnect();
  }, []);

  // Dynamic tooltip for the title only if it's too long
  const titleRef = useRef<HTMLDivElement>(null);
  const [titleOverflowed, setTitleOverflowed] = useState(false);
  useEffect(() => {
    const currentTitleRef = titleRef.current;
    if (!currentTitleRef) return;

    const checkOverflow = () => {
      // Create a temporary element to measure the full title width
      const tempSpan = document.createElement("span");
      // Copy style of real title
      const computedStyle = window.getComputedStyle(currentTitleRef);
      tempSpan.style.fontSize = computedStyle.fontSize;
      tempSpan.style.fontWeight = computedStyle.fontWeight;
      tempSpan.style.fontFamily = computedStyle.fontFamily;
      tempSpan.style.letterSpacing = computedStyle.letterSpacing;
      tempSpan.style.whiteSpace = "nowrap";
      tempSpan.style.position = "absolute"; // Don't affect layout
      tempSpan.style.visibility = "hidden"; // Don't show it

      tempSpan.textContent = currentTitleRef.textContent;
      document.body.appendChild(tempSpan);

      const contentWidth = tempSpan.offsetWidth;
      const containerWidth = currentTitleRef.clientWidth;

      setTitleOverflowed(contentWidth > containerWidth);

      document.body.removeChild(tempSpan);
    };

    checkOverflow();

    const observer = new ResizeObserver(checkOverflow);
    observer.observe(currentTitleRef);

    // Observe the parent
    if (currentTitleRef.parentElement) {
      observer.observe(currentTitleRef.parentElement);
    }

    return () => observer.disconnect();
  }, []);
  let titleContent = (
    <div
      ref={titleRef}
      className={cn(
        "md:overflow-hidden md:overflow-ellipsis md:whitespace-nowrap",
        "text-lg font-bold leading-tight",
      )}
    >
      {title}
    </div>
  );
  if (titleOverflowed && !isMobile) {
    titleContent = (
      <Tooltip side="top" content={title}>
        {titleContent}
      </Tooltip>
    );
  }

  const timeRange = formatTimeRange(dateDetails.startTime, dateDetails.endTime);

  return (
    <div className="relative">
      <Link
        href={`/${code}`}
        className={cn(
          "bg-background flex h-fit w-full flex-col rounded-lg p-4",
          "hover:bg-[color-mix(in_oklab,var(--color-background)_95%,var(--color-foreground))]",
          "[&:not(:has([data-actions]:active))]:active:bg-[color-mix(in_oklab,var(--color-background)_95%,var(--color-black))]",
        )}
      >
        {titleContent}
        <div className="text-sm opacity-50">{code}</div>
        <div className="flex flex-col gap-2 bg-inherit">
          <div className="mt-1 flex items-center gap-2">
            <CalendarRangeIcon className="h-5 w-5" />
            {(type === "specific" || type === "calendar") && (
              <DateRangeRow
                startDate={dateDetails.startDate}
                endDate={dateDetails.endDate}
              />
            )}
            {type === "weekday" && (
              <WeekdayRow weekdays={dateDetails.weekdays} />
            )}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <ClockIcon className="h-5 w-5" />
            {type === "calendar" ? (
              <span className="opacity-50">—</span>
            ) : (
              <>
                <span>
                  {timeRange.display}
                  {timeRange.pastMidnight && <sup className=""> +1</sup>}
                </span>
              </>
            )}
          </div>
          <div className="flex w-full items-center gap-2 bg-inherit">
            <UsersIcon className="h-5 w-5 shrink-0" />
            <div className="w-full bg-inherit" ref={participantRowRef}>
              <ParticipantRow participants={participants} numIcons={numIcons} />
            </div>
          </div>
        </div>

        {/* Spacer for buttons to avoid having <a> inside of <a> */}
        <div className="h-7.5 mt-2.5"></div>
      </Link>
      <div
        data-actions
        className="absolute bottom-4 left-4 flex items-end gap-2"
      >
        <DashboardShareButton title={title} code={code} />
        {myEvent && (
          <>
            <Tooltip content="Edit Event">
              <button className="cursor-pointer" onClick={navigateToEdit}>
                <div
                  className={cn(
                    "border-foreground w-fit rounded-full border p-1.5",
                    "hover:bg-foreground/20 active:bg-foreground/10",
                  )}
                >
                  <PencilIcon className="h-4 w-4" />
                </div>
              </button>
            </Tooltip>
            <Tooltip content="Delete Event">
              <button
                className="cursor-pointer"
                onClick={handleDelete}
                aria-label="Delete Event"
              >
                <div
                  className={cn(
                    "border-foreground w-fit rounded-full border p-1.5",
                    "hover:bg-error/20 hover:text-error hover:border-error",
                    "active:bg-error/40",
                  )}
                >
                  <Trash2Icon className="h-4 w-4" />
                </div>
              </button>
            </Tooltip>
          </>
        )}
      </div>
    </div>
  );
}
