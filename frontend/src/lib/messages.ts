import { MAX_DEFAULT_NAME_LENGTH } from "@/features/account/constants";
import { MAX_DISPLAY_NAME_LENGTH } from "@/features/event/availability/constants";
import {
  MAX_CALENDAR_DURATION,
  MAX_DATE_TIME_DURATION,
  MAX_TITLE_LENGTH,
  MAX_EVENT_CODE_LENGTH,
} from "@/features/event/editor/constants";

export const MESSAGES = {
  // generic errors
  ERROR_GENERIC: "An error occurred. Please try again.",
  ERROR_SERVICE_UNAVAILABLE: "Service unavailable, please try again later.",

  // full-page error titles
  ERROR_PAGE_TITLE: "Oops! Something went wrong.",
  ERROR_PAGE_TITLE_SERVER: "Man :(",
  ERROR_PAGE_TITLE_UNAVAILABLE: "Service Unavailable",
  ERROR_PAGE_CRASH: "Something went wrong on our end. Please try again later.",
  ERROR_RATE_LIMIT: "Too many requests. Please try again later.",
  ERROR_CAPTCHA_FAILED: "CAPTCHA verification failed. Please try again.",
  ERROR_CAPTCHA_BLOCKED: "CAPTCHA blocked.",

  // auth errors
  ERROR_EMAIL_MISSING: "Missing email.",
  ERROR_PASSWORD_MISSING: "Missing password.",
  ERROR_PASSWORD_WRONG: "Incorrect password.",
  ERROR_PASSWORD_REUSE: "Cannot reuse old password.",
  ERROR_PASSWORD_WEAK: "Password is not strong enough.",
  ERROR_PASSWORD_MISMATCH: "Passwords do not match.",
  ERROR_RESET_TOKEN_EXPIRED: "Reset session expired, we sent you a new code.",

  // availability errors
  ERROR_NAME_LENGTH: `Name must be ${MAX_DISPLAY_NAME_LENGTH} characters or less.`,
  ERROR_NAME_MISSING: "Missing name.",
  ERROR_NAME_TAKEN: "This name is unavailable.",
  ERROR_AVAILABILITY_MISSING: "Please select your availability on the grid.",

  // event errors
  ERROR_EVENT_NAME_MISSING: "Missing event name.",
  ERROR_EVENT_NAME_LENGTH: `Event name must be ${MAX_TITLE_LENGTH} characters or less.`,
  ERROR_EVENT_CODE_TAKEN: "This code is not available.",
  ERROR_EVENT_CODE_LENGTH: `Code must be ${MAX_EVENT_CODE_LENGTH} characters or less.`,
  ERROR_EVENT_CODE_FORMAT: "Use only letters, numbers, and dashes.",
  ERROR_EVENT_DATES_MISSING: "Please select possible dates for this event.",
  ERROR_EVENT_WEEKDAYS_MISSING: "Please select possible days for this event.",
  ERROR_EVENT_TIMES_MISSING: "Please select possible times for this event.",
  ERROR_EVENT_RANGE_INVALID: "Please select a valid date/time range.",
  ERROR_EVENT_TIMES_INVALID: "Please select a valid time range.",
  ERROR_DATE_TIME_EVENT_RANGE_TOO_LONG: `Too many days selected. Max is ${MAX_DATE_TIME_DURATION}.`,
  ERROR_CALENDAR_EVENT_RANGE_TOO_LONG: `Too many days selected. Max is ${MAX_CALENDAR_DURATION}.`,

  // default name errors
  ERROR_DEFAULT_NAME_LENGTH: `Max ${MAX_DEFAULT_NAME_LENGTH} characters.`,

  // success messages
  SUCCESS_EMAIL_SENT: "Email resent. Please check your inbox.",
  SUCCESS_PASSWORD_CHANGED: "Password changed successfully.",
  SUCCESS_PASSWORD_RESET: "Password has been reset successfully.",
  SUCCESS_PASSWORD_RESET_EMAIL_SENT:
    "Password reset email sent. Please check your inbox.",
  SUCCESS_LOGOUT: "You have been logged out.",
  SUCCESS_DEFAULT_NAME_SAVED: "Nickname saved successfully.",
  SUCCESS_DEFAULT_NAME_REMOVED: "Nickname removed successfully.",
  SUCCESS_EVENT_DELETE: "Event deleted successfully.",
  SUCCESS_SESSION_REMOVE: "Session removed successfully.",
  SUCCESS_SESSION_PRUNE: "All other sessions removed successfully.",
  SUCCESS_ACCOUNT_DELETE: "Account deleted successfully. Have a nice day!",

  // copy link messages
  COPY_LINK_SUCCESS: "Link copied to clipboard!",
  COPY_LINK_FAILURE: "Failed to copy link. Please try again.",

  // info messages
  INFO_NAME_AUTOFILLED:
    "You can change this behavior anytime in account settings.",
  INFO_ALREADY_LOGGED_IN: "You are already logged in.",
  INFO_NOT_LOGGED_IN: "You are not logged in.",
  INFO_EVENT_PASSED: "All dates in this event have passed.",
  INFO_ADD_AVAILABILITY: "Add your availability by clicking the button above.",
  INFO_ADD_AVAILABILITY_MOBILE:
    "Add your availability by clicking the button below.",
  INFO_COPY_SHARE_LINK: "Copy and share the link so others can join!",
  INFO_UNSELECTED_DATE_TIME_RANGE:
    "Select dates and times to see a preview of the event grid.",
  INFO_UNSELECTED_WEEK_RANGE:
    "Select days and times to see a preview of the event grid.",
  INFO_UNSELECTED_CALENDAR_RANGE:
    "Select dates to see a preview of the event grid.",
  INFO_NO_OVERLAP:
    "Literally no one is free at the same time. This is NOT making it out of the group chat...",
  INFO_NO_IDEAL_TIMES:
    "There are no times that work for everyone. Times with an indicator are the best options.",
  INFO_DRAG_DATES: "Drag to select multiple days",

  // form error messages
  FORM_NOT_FILLED: "Please fill out all fields.",
  FORM_HAS_ERRORS: "Please fix the displayed errors.",
};
