import React, { useState } from "react";

import { Slot } from "@radix-ui/react-slot";
import { CircleQuestionMarkIcon } from "lucide-react";

import { FloatingDrawer } from "@/features/drawer";
import { FloatingDrawerProps } from "@/features/drawer/props";
import Tooltip, { TooltipSide } from "@/features/system-feedback/tooltip/base";
import usePointerType from "@/lib/hooks/use-pointer-type";
import { cn } from "@/lib/utils/classname";

export type InfoPointProps = {
  /**
   * The side the tooltip should appear on when hovering.
   *
   * @default "top"
   */
  tooltipSide?: TooltipSide;
  /**
   * The title displayed on the drawer when tapping the info point on mobile.
   */
  title: string;
  /**
   * Hidden description for use with screen readers.
   */
  description: string;
  /**
   * The content to be displayed on desktop when hovering the info point.
   */
  tooltipContent: React.ReactNode;
  /**
   * The content to be displayed on mobile when tapping the info point.
   */
  drawerContent: React.ReactNode;
  /**
   * The nesting level of the drawer displayed on mobile.
   */
  drawerNesting?: FloatingDrawerProps["nested"];
  /**
   * Optional styling for the info point icon. Does not affect the content in the tooltip
   * or drawer.
   */
  className?: string;
  /**
   * An optional custom trigger.
   */
  children?: React.ReactNode;
};

export default function InfoPoint({
  tooltipSide = "top",
  title,
  description,
  tooltipContent,
  drawerContent,
  drawerNesting,
  className,
  children,
}: InfoPointProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pointerType = usePointerType();

  const Trigger = children ? Slot : "button";

  return (
    <>
      <Tooltip side={tooltipSide} content={tooltipContent}>
        <Trigger
          onClick={() => setDrawerOpen(pointerType === "coarse")}
          aria-label={description}
          className="cursor-help"
        >
          {children ?? (
            <CircleQuestionMarkIcon
              className={cn("text-foreground opacity-75", className)}
            />
          )}
        </Trigger>
      </Tooltip>
      <FloatingDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={title}
        description={description}
        nested={drawerNesting}
      >
        {drawerContent}
      </FloatingDrawer>
    </>
  );
}
