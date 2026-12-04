"use client";

import { useEffect, useRef, useState } from "react";

import { EyeClosedIcon, EyeIcon, TriangleAlertIcon } from "lucide-react";

import PasswordCriteria from "@/features/auth/components/password-criteria";
import { cn } from "@/lib/utils/classname";

type FieldType = "text" | "email" | "password";

type BaseProps = {
  id: string;
  type: FieldType;
  label: string;
  value: string;
  onFocus?: () => void;
  onBlur?: () => void;
  disabled?: boolean;
  error?: string;
  hideErrorIcon?: boolean;
  className?: string;
  showPasswordCriteria?: boolean;
  passwordCriteria?: { [key: string]: boolean };
  placeholder?: string;
};

type LengthProps =
  | {
      maxLength: number;
      onChange: (value: string, lengthError: boolean) => void;
    }
  | {
      maxLength?: never;
      onChange: (value: string) => void;
    };

type OutlinedProps = {
  fieldStyle: "outlined";
  inlineErrorPosition?: never;
};

type InlineProps = {
  fieldStyle: "inline";
  inlineErrorPosition?: "top" | "bottom";
};

type TextInputFieldProps = BaseProps &
  (OutlinedProps | InlineProps) &
  LengthProps;

export default function TextInputField(props: TextInputFieldProps) {
  const {
    id,
    type,
    fieldStyle,
    label,
    value,
    onChange,
    onFocus,
    onBlur,
    disabled = false,
    error,
    hideErrorIcon = false,
    inlineErrorPosition = "bottom",
    className,
    showPasswordCriteria = false,
    passwordCriteria = {},
    placeholder,
    maxLength,
  } = props;
  const [showPassword, setShowPassword] = useState(false);

  // determine input type
  const isPassword = type === "password";
  const inputType = isPassword ? (showPassword ? "text" : "password") : type;

  const handleChange = (next: string) => {
    const tooLong = maxLength && next.length > maxLength;
    if (maxLength !== undefined) {
      onChange(next, tooLong ? true : false);
    } else {
      onChange(next);
    }
  };

  const errorId = `${id}-error`;

  // ref for placeholder size
  const labelRef = useRef<HTMLLabelElement>(null);
  const [labelWidth, setLabelWidth] = useState(0);
  useEffect(() => {
    if (fieldStyle === "inline") return;

    const measureLabel = () => {
      if (labelRef.current) {
        // This accounts for the label being scaled down when floated
        setLabelWidth(labelRef.current.offsetWidth * 0.75);
      }
    };

    // Measure on mount and dependency changes
    measureLabel();

    // Also measure on window resize (mostly for zooming)
    window.addEventListener("resize", measureLabel);
    // Cleanup on unmount
    return () => {
      window.removeEventListener("resize", measureLabel);
    };
  }, [label, error, fieldStyle]);
  const labelStartPos = "1rem"; // Equal to left-4

  // border element classes
  const borderClasses = cn(
    "pointer-events-none absolute inset-0 rounded-full",
    "border peer-focus:border-2",
    error ? "border-error" : "border-foreground",
  );

  const inlineError = (className?: string) =>
    fieldStyle === "inline" && error ? (
      <p
        id={errorId}
        className={cn(
          "text-error flex items-center gap-1 text-sm font-normal",
          hideErrorIcon && "px-1",
          className,
        )}
        aria-live="polite"
      >
        {!hideErrorIcon && (
          <TriangleAlertIcon
            className="inline h-4 w-4 shrink-0"
            strokeWidth={2}
          />
        )}
        {error}
      </p>
    ) : null;

  return (
    <div
      className={cn(
        // Anchor the field on the actual text field based on where the error is
        fieldStyle === "inline" &&
          (inlineErrorPosition === "top"
            ? "inline-block"
            : "inline-flex flex-col"),
        "w-full",
        disabled && "opacity-50",
        className,
      )}
    >
      {fieldStyle === "inline" && (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      )}

      {inlineErrorPosition === "top" && inlineError()}

      <div className="relative">
        {/* --- input field --- */}
        <input
          type={inputType}
          id={id}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          disabled={disabled}
          // a space triggers the placeholder-shown state for the floating label
          placeholder={fieldStyle === "inline" ? placeholder || label : " "}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "peer w-full bg-transparent",
            "focus:outline-none",
            fieldStyle === "inline"
              ? "border-b-1 border-foreground/60 px-1"
              : // Transparent border for proper spacing, actual border handled separately
                "rounded-full border border-transparent px-4 py-2",
            isPassword && "pr-10",
            disabled && "cursor-not-allowed",
          )}
        />

        {fieldStyle === "outlined" && (
          <>
            {/* --- border for outlined style --- */}
            {/**
             * There are two stacked borders, one with a cutout for the label (using a CSS
             * mask) and another that fills that gap with a full border. The second border
             * fades out when the label is floated.
             *
             * The size of the cutout is determined by the label width, measured with a ref.
             */}
            <div
              className={borderClasses}
              style={{
                maskImage: `linear-gradient(
                    to right,
                    black 0px,
                    black ${labelStartPos},
                    transparent ${labelStartPos},
                    transparent calc(${labelStartPos} + ${labelWidth}px),
                    black calc(${labelStartPos} + ${labelWidth}px)
                  ),
                  linear-gradient(black, black)
                `,
                maskSize: "100% 50%, 100% 50%",
                maskPosition: "top, bottom",
                maskRepeat: "no-repeat",
              }}
            />
            <div
              className={cn(
                borderClasses,
                "transition-opacity duration-200 ease-in-out",
                "peer-autofill:opacity-0 peer-focus:opacity-0 peer-[:not(:placeholder-shown)]:opacity-0",
              )}
            />

            {/* --- floating label --- */}
            <label
              htmlFor={id}
              ref={labelRef}
              id={error ? errorId : undefined}
              className={cn(
                "pointer-events-none absolute left-4 origin-[0_0] cursor-text select-none px-1",
                "transition-[top,scale] duration-200 ease-in-out",
                className,

                // --- Floating Animation ---
                // State when placeholder is shown (input is empty)
                "peer-placeholder-shown:top-2.5 peer-placeholder-shown:scale-100",

                // State when floated (on focus or when value exists)
                "peer-focus:top-[-0.55rem] peer-focus:scale-75",
                "peer-autofill:top-[-0.55rem] peer-autofill:scale-75",
                "peer-[:not(:placeholder-shown)]:top-[-0.55rem] peer-[:not(:placeholder-shown)]:scale-75",

                // colors
                error
                  ? "text-error" // error
                  : "text-foreground/50", // default
              )}
            >
              {error ? (
                <span className="flex items-center gap-1">
                  <TriangleAlertIcon className={className} aria-hidden="true" />
                  {error}
                </span>
              ) : (
                label
              )}
            </label>
          </>
        )}

        {/* --- trailing icon --- */}
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            {showPassword ? (
              <EyeIcon className="h-5 w-5" />
            ) : (
              <EyeClosedIcon className="h-5 w-5" />
            )}
          </button>
        )}
      </div>

      {inlineErrorPosition === "bottom" && inlineError("mt-1")}

      <PasswordCriteria
        open={showPasswordCriteria}
        criteria={passwordCriteria}
      />
    </div>
  );
}
