import { useEffect, useRef, useState } from "react";

import { fetchEventSource } from "@microsoft/fetch-event-source";
import { useRouter } from "next/navigation";

import { useToast } from "@/features/system-feedback";
import {
  LiveUpdateAddUpdateEvent,
  LiveUpdateEvent,
  LiveUpdateRemoveEvent,
} from "@/lib/utils/api/live-updates/types";

export function useLiveUpdates(
  eventCode: string,
  liveAddParticipant: (data: LiveUpdateAddUpdateEvent) => void,
  liveUpdateParticipant: (data: LiveUpdateAddUpdateEvent) => boolean,
  liveRemoveParticipant: (data: LiveUpdateRemoveEvent) => boolean,
) {
  const [liveUpdatesPaused, setLiveUpdatesPaused] = useState(false);
  const [liveUpdatesStopped, setliveUpdatesStopped] = useState(false);
  const router = useRouter();
  const idleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleToastRef = useRef<number | null>(null);

  // RETRY LOGIC
  // Incremented to force a new connection
  const [reconnectKey, setReconnectKey] = useState(0);
  // Whether the page was hidden at some point since the connection opened
  const wasHiddenRef = useRef(false);
  // Whether a silent reconnect has been used since the last successful connection
  const hasRetriedRef = useRef(false);
  // Whether a reconnect is waiting for the page to become visible
  const pendingReconnectRef = useRef(false);

  const { addToast, removeToast } = useToast();

  // Keep the handlers in a ref so we don't reconnect every time the results data changes
  const handlersRef = useRef({
    liveAddParticipant,
    liveUpdateParticipant,
    liveRemoveParticipant,
  });
  useEffect(() => {
    handlersRef.current = {
      liveAddParticipant,
      liveUpdateParticipant,
      liveRemoveParticipant,
    };
  }, [liveAddParticipant, liveUpdateParticipant, liveRemoveParticipant]);

  // Handle idle timeout and reconnection
  useEffect(() => {
    if (liveUpdatesStopped) return;

    const resetTimeout = () => {
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current);
      }
      idleTimeoutRef.current = setTimeout(
        () => {
          setLiveUpdatesPaused(true);
          if (idleToastRef.current) return; // Already showing toast
          idleToastRef.current = addToast(
            "info",
            "You've been idle for a while. Interact with the page to resume live updates.",
            {
              isPersistent: true,
              title: "LIVE UPDATES PAUSED",
            },
          );
        },
        1000 * 60 * 10,
      ); // 10 minutes
    };

    const handleActivity = () => {
      if (liveUpdatesPaused) {
        router.refresh();
        setLiveUpdatesPaused(false);
        if (idleToastRef.current) {
          removeToast(idleToastRef.current);
          idleToastRef.current = null;
        }
      }
      resetTimeout();
    };

    resetTimeout();

    window.addEventListener("mousemove", handleActivity);
    window.addEventListener("mousedown", handleActivity);
    window.addEventListener("keydown", handleActivity);
    window.addEventListener("touchstart", handleActivity);
    window.addEventListener("scroll", handleActivity);

    return () => {
      window.removeEventListener("mousemove", handleActivity);
      window.removeEventListener("mousedown", handleActivity);
      window.removeEventListener("keydown", handleActivity);
      window.removeEventListener("touchstart", handleActivity);
      window.removeEventListener("scroll", handleActivity);
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current);
      }
    };
  }, [liveUpdatesStopped, liveUpdatesPaused, router, addToast, removeToast]);

  // Track when the page is hidden, and run any reconnect that was waiting for the page
  // to become visible again
  useEffect(() => {
    if (liveUpdatesStopped) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        wasHiddenRef.current = true;
        return;
      }
      if (pendingReconnectRef.current) {
        pendingReconnectRef.current = false;
        router.refresh();
        setReconnectKey((key) => key + 1);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [liveUpdatesStopped, router]);

  useEffect(() => {
    if (liveUpdatesStopped) return;
    if (liveUpdatesPaused) return;

    const ctrl = new AbortController();

    fetchEventSource(
      process.env.NEXT_PUBLIC_API_URL + `/event/get-updates/${eventCode}/`,
      {
        signal: ctrl.signal,
        credentials: "include",
        async onopen(response) {
          if (response.ok) {
            wasHiddenRef.current = document.hidden;
            hasRetriedRef.current = false;
          } else {
            if (response.status === 503) {
              const errorData = await response.json();
              addToast(
                "info",
                (errorData?.error?.general?.[0] ||
                  "Live updates are currently unavailable.") +
                  " Refresh the page to retry.",
                {
                  isPersistent: true,
                },
              );
            }
            setliveUpdatesStopped(true);
            ctrl.abort();
          }
        },
        onmessage(msg) {
          if (!msg.data) return; // Ignore pings

          const data = JSON.parse(msg.data) as LiveUpdateEvent;
          switch (data.action) {
            case "add":
              handlersRef.current.liveAddParticipant(data);
              break;
            case "update": {
              const updated = handlersRef.current.liveUpdateParticipant(data);
              const subject = data.is_you ? "You" : data.display_name;
              const pronoun = data.is_you ? "your" : "their";
              if (updated) {
                addToast("info", `${subject} updated ${pronoun} availability.`);
              }
              break;
            }
            case "remove":
              handlersRef.current.liveRemoveParticipant(data);
              break;
            case "event_edit":
              addToast(
                "info",
                `The event was edited, reload the page for updates.`,
                {
                  isPersistent: true,
                  title: "EVENT UPDATED",
                },
              );
              setliveUpdatesStopped(true);
              break;
            default:
              console.warn("Unknown action received in live update:", data);
              return;
          }
        },
        onerror(err) {
          // Prevent automatic retry
          ctrl.abort();

          // The connection most likely dropped while the page was in the background
          // (e.g. a mobile browser suspending the app), so reconnect quietly once. If
          // still hidden, wait until the page is visible, since it'd just fail again.
          if (wasHiddenRef.current && !hasRetriedRef.current) {
            hasRetriedRef.current = true;
            if (document.hidden) {
              pendingReconnectRef.current = true;
            } else {
              router.refresh();
              setReconnectKey((key) => key + 1);
            }
            throw err;
          }

          setliveUpdatesStopped(true);
          addToast(
            "info",
            "Failed to connect to live updates. Refresh the page to retry.",
            {
              isPersistent: true,
            },
          );
          throw err;
        },
        // Keep the connection open while hidden, so switching windows on desktop
        // doesn't reconnect and refresh. Dropped connections are handled in onerror.
        openWhenHidden: true,
      },
    );

    return () => {
      ctrl.abort();
    };
  }, [
    addToast,
    eventCode,
    liveUpdatesStopped,
    liveUpdatesPaused,
    reconnectKey,
    router,
  ]);
}
