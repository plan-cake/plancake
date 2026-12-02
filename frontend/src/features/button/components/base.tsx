"use client";

import {
  ReactElement,
  cloneElement,
  forwardRef,
  useEffect,
  useState,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useHotkeys } from "react-hotkeys-hook";

import LoadingSpinner from "@/components/loading-spinner";
import { BaseButtonProps, ButtonStyle } from "@/features/button/props";
import HotkeyBadge from "@/features/system-feedback/hotkeys/components/hotkey-badge";
import ShortcutTooltip from "@/features/system-feedback/hotkeys/components/shortcut-tooltip";
import { SHORTCUT_MODE_SCOPE } from "@/features/system-feedback/hotkeys/constants";
import { useShortcuts } from "@/features/system-feedback/hotkeys/context";
import Tooltip from "@/features/system-feedback/tooltip/base";
import { cn } from "@/lib/utils/classname";

type ButtonState = "rest" | "loading" | "disabled";

// Used for forwardRef when using libraries like Radix UI
type Ref = HTMLButtonElement | HTMLAnchorElement;

const BaseButton = forwardRef<Ref, BaseButtonProps>(
  (
    {
      _buttontype,
      type,
      buttonStyle,
      icon,
      label,
      shrinkOnMobile = false,
      tooltip,
      loading = false,
      disabled = false,
      href,
      target,
      onClick,
      loadOnSuccess = false,
      hotkey,
      fullWidth = false,
      className,
      ...props // for forwardRef
    },
    ref, // for forwardRef
  ) => {
    // validate props
    if (!icon && !label) throw new Error("Button must have an icon or a label");
    if (shrinkOnMobile && (!icon || !label))
      throw new Error(
        "Button cannot shrink on mobile without both an icon and a label",
      );
    if (_buttontype === "link" && !href)
      throw new Error("Link Button must specify href");
    if (_buttontype === "action" && !onClick)
      throw new Error("Action Button must specify onClick");

    const [tooltipOpen, setTooltipOpen] = useState(false);

    const [isLoading, setIsLoading] = useState(loading);
    useEffect(() => {
      setIsLoading(loading);
    }, [loading]);

    const onClickHandler = async (e?: React.MouseEvent<HTMLButtonElement>) => {
      if (isLoading) return;
      if (!onClick) return;
      setIsLoading(true);
      const success = (await onClick!(e)) ?? true; // default to successful if unspecified
      if (loadOnSuccess) {
        if (!success) {
          setIsLoading(false);
        }
        return;
      } else {
        setIsLoading(false);
      }
    };

    // Hotkey handling
    const router = useRouter();
    const { endShortcutMode } = useShortcuts();
    const hotkeyHandler = () => {
      if (hotkey?.type === "shortcut") {
        endShortcutMode(false);
      }

      switch (_buttontype) {
        case "action":
        case "empty":
          // Don't let the mouse event be passed as undefined
          onClickHandler({} as React.MouseEvent<HTMLButtonElement>);
          break;
        case "link":
          if (href) {
            router.push(href);
          }
          break;
      }
    };
    useHotkeys(hotkey?.keys ?? "", hotkeyHandler, {
      preventDefault: true,
      eventListenerOptions: { capture: true },
      enableOnContentEditable: true,
      enableOnFormTags: true,
      ...hotkey?.options,
      enabled: !!hotkey && !disabled && !isLoading,
      scopes: hotkey?.type === "shortcut" ? [SHORTCUT_MODE_SCOPE] : undefined,
    });

    const baseClasses = cn(
      "text-nowrap rounded-full font-medium flex flex-row items-center gap-1 relative",
    );
    const focusClasses = cn(
      "group-focus-visible:rounded-full group-focus-visible:outline-2",
      "group-focus-visible:outline-offset-2 group-focus-visible:outline-foreground",
    );
    const loadingHideClass = isLoading ? "opacity-0" : "";
    const cursorClass = isLoading
      ? "cursor-default"
      : disabled
        ? "cursor-not-allowed"
        : "cursor-pointer";
    const buttonState = isLoading ? "loading" : disabled ? "disabled" : "rest";
    const [styleClasses, spinnerClasses, [hotkeyClasses, litHotkeyClasses]] =
      getStyleClasses(
        buttonStyle,
        !!icon,
        !!label,
        buttonState,
        shrinkOnMobile,
      );
    const labelClass = shrinkOnMobile ? "hidden md:block" : "";

    // pretty ugly, but it allows the icon to be specified without a className for DRY
    // instead, we specify the styling (really just the size) here
    const iconComponent =
      icon &&
      cloneElement(icon as ReactElement<{ className: string }>, {
        className: cn("h-6 w-6 p-0.5", loadingHideClass),
      });

    const {
      badgeDisplay = "button",
      type: hotkeyType = "normal",
      shortcutTooltipSide = undefined,
    } = hotkey ?? {};
    const hotkeyBadge = hotkey &&
      hotkeyType === "normal" &&
      badgeDisplay === "button" && (
        <div className={cn("ml-1 hidden md:block", loadingHideClass)}>
          <HotkeyBadge
            hotkey={hotkey.keys}
            disabled={disabled}
            keyClassName={cn(hotkeyClasses, hotkey.baseClassName)}
            litKeyClassName={cn(litHotkeyClasses, hotkey.litClassName)}
          />
        </div>
      );
    const shortcutTooltip =
      hotkey && hotkeyType === "shortcut" ? (
        <ShortcutTooltip
          hotkey={hotkey.keys}
          side={shortcutTooltipSide}
          disabled={tooltipOpen}
        >
          <div className="pointer-events-none absolute inset-0" />
        </ShortcutTooltip>
      ) : null;

    const buttonContent = (
      <div
        className={cn(
          baseClasses,
          cursorClass,
          styleClasses,
          focusClasses,
          className,
        )}
      >
        {icon && iconComponent}
        {label && (
          <span className={cn(labelClass, loadingHideClass)}>{label}</span>
        )}
        {hotkeyBadge}
        {isLoading && (
          <LoadingSpinner
            className={cn("centered-absolute h-6 w-6", spinnerClasses)}
          />
        )}
        {shortcutTooltip}
      </div>
    );

    let buttonComponent;

    if (disabled || isLoading) {
      buttonComponent = (
        <button
          disabled
          type={type}
          ref={ref as React.Ref<HTMLButtonElement>}
          {...props}
          className={fullWidth ? "w-full" : undefined}
        >
          {buttonContent}
        </button>
      );
    } else if (_buttontype === "link") {
      buttonComponent = (
        <Link
          ref={ref as React.Ref<HTMLAnchorElement>}
          {...props}
          className={cn(
            "group focus:outline-none",
            fullWidth && "block w-full",
          )}
          href={href!}
          target={target ?? undefined}
        >
          {buttonContent}
        </Link>
      );
    } else {
      buttonComponent = (
        <button
          type={type}
          ref={ref as React.Ref<HTMLButtonElement>}
          {...props}
          className={cn("group focus:outline-none", fullWidth && "w-full")}
          onClick={onClickHandler}
        >
          {buttonContent}
        </button>
      );
    }

    if (tooltip != null || (hotkey && badgeDisplay === "tooltip")) {
      let tooltipContent: React.ReactNode = tooltip;
      if (hotkey && hotkeyType === "normal" && badgeDisplay === "tooltip") {
        tooltipContent = (
          <div className="flex flex-col items-center">
            {tooltip}
            <HotkeyBadge
              hotkey={hotkey!.keys}
              keyClassName="text-background border-background"
              litKeyClassName="text-background/50 border-background/50"
            />
          </div>
        );
      }
      buttonComponent = (
        <Tooltip
          content={tooltipContent}
          onOpenChange={(open) => {
            setTooltipOpen(open);
          }}
        >
          {buttonComponent}
        </Tooltip>
      );
    }

    return buttonComponent;
  },
);

BaseButton.displayName = "BaseButton";
export default BaseButton;

function getStyleClasses(
  style: ButtonStyle,
  hasIcon: boolean,
  hasLabel: boolean,
  state: ButtonState,
  shrinkOnMobile: boolean,
) {
  let paddingShrink = 0;
  let styleClasses;
  let spinnerClasses = "text-white";
  let hotkeyClasses = "text-white border-white";
  let litHotkeyClasses = "text-white/50 border-white/50";
  switch (style) {
    case "primary":
      switch (state) {
        case "rest":
          styleClasses = cn(
            "bg-accent text-white",
            "active:bg-[color-mix(in_oklab,var(--color-accent)_100%,black_10%)]",
            "hover:bg-[color-mix(in_oklab,var(--color-accent)_100%,white_10%)]",
          );
          break;
        case "loading":
          styleClasses =
            "bg-[color-mix(in_oklab,var(--color-accent)_100%,black_20%)]";
          break;
        case "disabled":
          styleClasses =
            "bg-gray-200 text-[#ffffff] dark:bg-gray-300/25 dark:text-gray-300";
          break;
      }
      break;
    case "secondary":
      switch (state) {
        case "rest":
          styleClasses =
            "border-accent hover:bg-accent/25 border-2 active:bg-accent/40";
          break;
        case "loading":
          styleClasses = "border-accent border-2 bg-accent/40";
          break;
        case "disabled":
          styleClasses =
            "border-gray-200 border-2 text-gray-300 dark:border-gray-400";
          break;
      }
      paddingShrink = 0.5;
      spinnerClasses = "text-foreground";
      hotkeyClasses = "text-foreground border-foreground";
      litHotkeyClasses = "text-foreground/50 border-foreground/50";
      break;
    case "frosted glass":
      switch (state) {
        case "rest":
          styleClasses = "frosted-glass frosted-glass-button";
          break;
        case "loading":
          styleClasses = "frosted-glass frosted-glass-button-loading";
          break;
        case "disabled":
          styleClasses = "frosted-glass text-violet/40 dark:text-white/40";
          break;
      }
      paddingShrink = 0.25;
      spinnerClasses = "text-foreground";
      hotkeyClasses = "text-foreground border-foreground";
      litHotkeyClasses = "text-foreground/50 border-foreground/50";
      break;
    case "frosted glass inset":
      switch (state) {
        case "rest":
          styleClasses = "frosted-glass-inset frosted-glass-inset-button";
          break;
        case "loading":
          styleClasses =
            "frosted-glass-inset frosted-glass-inset-button-loading";
          break;
        case "disabled":
          styleClasses =
            "frosted-glass-inset text-violet/40 dark:text-white/40";
          break;
      }
      spinnerClasses = "text-foreground";
      hotkeyClasses = "text-foreground border-foreground";
      litHotkeyClasses = "text-foreground/50 border-foreground/50";
      break;
    case "bordered semi-transparent":
      switch (state) {
        case "rest":
          styleClasses =
            "text-accent-text bg-accent/15 hover:bg-accent/25 active:bg-accent/40 border-2 border-accent";
          paddingShrink = 0.5;
          break;
        case "loading":
          styleClasses = "bg-accent/20 border-2 border-accent";
          paddingShrink = 0.5;
          break;
        case "disabled":
          styleClasses =
            "text-[#ffffff] dark:text-gray-400 bg-gray-200 dark:bg-gray-400/25";
          break;
      }
      spinnerClasses = "text-accent-text";
      hotkeyClasses = "text-accent-text border-accent-text";
      litHotkeyClasses = "text-accent-text/50 border-accent-text/50";
      break;
    case "semi-transparent":
      switch (state) {
        case "rest":
          styleClasses =
            "text-accent-text bg-accent/15 hover:bg-accent/25 active:bg-accent/40";
          break;
        case "loading":
          styleClasses = "bg-accent/20";
          break;
        case "disabled":
          styleClasses =
            "text-[#ffffff] dark:text-gray-400 bg-gray-200 dark:bg-gray-400/25";
          break;
      }
      spinnerClasses = "text-accent-text";
      hotkeyClasses = "text-accent-text border-accent-text";
      litHotkeyClasses = "text-accent-text/50 border-accent-text/50";
      break;
    case "transparent":
      switch (state) {
        case "rest":
          styleClasses =
            "text-accent font-bold hover:bg-accent/25 active:bg-accent/40";
          break;
        case "loading":
          styleClasses = "font-bold bg-accent/20";
          break;
        case "disabled":
          styleClasses = "font-bold text-gray-300 dark:text-gray-400";
          break;
      }
      spinnerClasses = "text-accent";
      hotkeyClasses = "text-accent border-accent";
      litHotkeyClasses = "text-accent/50 border-accent/50";
      break;
    case "danger":
      switch (state) {
        case "rest":
          styleClasses = cn(
            "bg-transparent text-error font-bold border-2 border-error",
            "active:border-[color-mix(in_oklab,var(--color-error)_100%,black_10%)]",
            "active:bg-[color-mix(in_oklab,var(--color-error)_100%,black_10%)] active:text-white",
            "hover:bg-error hover:text-white",
          );
          paddingShrink = 0.5;
          break;
        case "loading":
          styleClasses =
            "bg-[color-mix(in_oklab,var(--color-error)_100%,black_20%)] font-bold";
          break;
        case "disabled":
          styleClasses =
            "bg-gray-200 text-[#ffffff] dark:bg-gray-300/25 dark:text-gray-300 font-bold";
          break;
      }
      hotkeyClasses = "text-error border-error";
      litHotkeyClasses = "text-error/50 border-error/50";
      break;
  }
  const paddingClasses = getPaddingClasses(
    hasIcon,
    hasLabel,
    shrinkOnMobile,
    paddingShrink,
  );
  return [
    cn(styleClasses, paddingClasses),
    spinnerClasses,
    [hotkeyClasses, litHotkeyClasses],
  ];
}

// I know this looks bad, but tailwind needs the full class names to be defined
function getPaddingClasses(
  hasIcon?: boolean,
  hasLabel?: boolean,
  shrinkOnMobile?: boolean,
  paddingShrink?: number,
) {
  let paddingClasses = "";
  switch (paddingShrink) {
    case 0.5:
      paddingClasses = "p-1.5 ";
      break;
    case 0.25:
      paddingClasses = "p-1.75 ";
      break;
    default:
      paddingClasses = "p-2 ";
      break;
  }
  if (hasIcon) {
    if (hasLabel) {
      switch (paddingShrink) {
        case 0.5:
          paddingClasses += shrinkOnMobile
            ? "md:pr-3.5 md:pl-2"
            : "pr-3.5 pl-2";
          break;
        case 0.25:
          paddingClasses += shrinkOnMobile
            ? "md:pr-3.75 md:pl-2.25"
            : "pr-3.75 pl-2.25";
          break;
        default:
          paddingClasses += shrinkOnMobile
            ? "md:pr-4 md:pl-2.5"
            : "pr-4 pl-2.5";
          break;
      }
    }
  } else {
    switch (paddingShrink) {
      case 0.5:
        paddingClasses += "px-3.5";
        break;
      case 0.25:
        paddingClasses += "px-3.75";
        break;
      default:
        paddingClasses += "px-4";
        break;
    }
  }
  return paddingClasses;
}
