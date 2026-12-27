import {
  AccountData,
  ActiveSessionList,
  AllAvailability,
  AvailabilityAddData,
  CustomCode,
  DashboardData,
  DisplayName,
  Email,
  EmailVerification,
  EventCode,
  EventDetails,
  EventDisplayNameData,
  EventEditData,
  GuestData,
  GuestDataSummary,
  GuestImportData,
  LoginData,
  MessageResponse,
  NewEventData,
  Password,
  PasswordChangeData,
  PasswordResetCodeCheckData,
  PasswordResetData,
  PasswordResetToken,
  RegisterData,
  SelfAvailability,
  SessionId,
} from "@/lib/utils/api/types";

/**
 * A helper to define an API endpoint route object.
 * @template Res The expected response type.
 * @template Req The expected request body/query parameter type.
 * @param url The path of the API endpoint, not including the base URL.
 */
function route<Res, Req = void>(url: string) {
  return {
    url,
    // Just for type inference, not used at runtime
    __req: undefined as unknown as Req,
    __res: undefined as unknown as Res,
  } as const;
}

type CaptchaToken = {
  captcha_token: string;
};

// Helpers to extract types from the route object
export type InferReq<T> = T extends { __req: infer R } ? R : never;
export type InferRes<T> = T extends { __res: infer R } ? R : never;

/**
 * Every API endpoint the frontend calls.
 *
 * The `@throws` notes list the errors an endpoint returns on purpose, as
 * `status code - when`. The code is what to check with `hasCode`, if there is one. On top
 * of those, any endpoint can return 400 for invalid input, 429 if rate limited, and
 * 500 or 503 if something goes wrong on the server. Endpoints that need an account
 * return 401 if the user isn't logged in.
 */
export const ROUTES = {
  auth: {
    /**
     * Registers a new user account that cannot be used until the email is verified.
     * @method POST
     * @throws 400 password_weak - If the password is not strong enough.
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     */
    register: route<MessageResponse, RegisterData & CaptchaToken>(
      "/auth/register/",
    ),
    /**
     * Verifies the email address of an unverified user account.
     * @method POST
     * @throws 400 - If the verification code is invalid.
     */
    verifyEmail: route<MessageResponse, EmailVerification>(
      "/auth/verify-email/",
    ),
    /**
     * Logs in a user account.
     * @method POST
     * @throws 400 - If the email or password is incorrect.
     * @throws 409 conflict - If the user is already logged in.
     */
    login: route<AccountData, LoginData>("/auth/login/"),
    /**
     * Checks if the user is logged in, and returns account data if so.
     * @method GET
     * @throws 401 - If the user is not logged in.
     */
    checkAccountAuth: route<AccountData>("/auth/check-account-auth/"),
    /**
     * Starts the password reset process by sending a password reset email.
     * @method POST
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     */
    startPasswordReset: route<MessageResponse, Email & CaptchaToken>(
      "/auth/start-password-reset/",
    ),
    /**
     * Exchanges a password reset code for a password reset token.
     * @method POST
     * @throws 400 - If the verification code is invalid.
     * @throws 400 - If the email doesn't match the logged-in account.
     */
    checkPasswordResetCode: route<
      PasswordResetToken,
      PasswordResetCodeCheckData
    >("/auth/check-password-reset-code/"),
    /**
     * Given a valid password reset token, resets the password for a user account.
     * @method POST
     * @throws 400 password_weak - If the new password is not strong enough.
     * @throws 400 password_reused - If the new password is the same as the old one.
     * @throws 400 invalid_reset_token - If the reset token is invalid or expired.
     */
    resetPassword: route<MessageResponse, PasswordResetData>(
      "/auth/reset-password/",
    ),
    /**
     * Logs out the current user.
     * @method POST
     */
    logout: route<MessageResponse>("/auth/logout/"),
  },
  event: {
    /**
     * Creates a 'date' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 400 code_unavailable - If the custom code is taken.
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     */
    dateCreate: route<EventCode, NewEventData & CaptchaToken>(
      "/event/date-create/",
    ),
    /**
     * Creates a 'week' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 400 code_unavailable - If the custom code is taken.
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     */
    weekCreate: route<EventCode, NewEventData & CaptchaToken>(
      "/event/week-create/",
    ),
    /**
     * Creates a 'calendar' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 400 code_unavailable - If the custom code is taken.
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     */
    calendarCreate: route<EventCode, NewEventData & CaptchaToken>(
      "/event/calendar-create/",
    ),
    /**
     * Checks if a custom event code is available for use.
     * @method POST
     * @throws 400 code_unavailable - If the custom code is taken.
     */
    checkCode: route<MessageResponse, CustomCode>("/event/check-code/"),
    /**
     * Edits the details of a 'date' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 401 - If the user isn't logged in or a guest.
     * @throws 403 - If the user is not the creator of the event.
     * @throws 404 - If the event doesn't exist.
     */
    dateEdit: route<MessageResponse, EventEditData>("/event/date-edit/"),
    /**
     * Edits the details of a 'week' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 401 - If the user isn't logged in or a guest.
     * @throws 403 - If the user is not the creator of the event.
     * @throws 404 - If the event doesn't exist.
     */
    weekEdit: route<MessageResponse, EventEditData>("/event/week-edit/"),
    /**
     * Edits the details of a 'calendar' type event.
     * @method POST
     * @throws 400 - If the timeslots are invalid.
     * @throws 401 - If the user isn't logged in or a guest.
     * @throws 403 - If the user is not the creator of the event.
     * @throws 404 - If the event doesn't exist.
     */
    calendarEdit: route<MessageResponse, EventEditData>(
      "/event/calendar-edit/",
    ),
    /**
     * Deletes an event.
     * @method POST
     * @throws 401 - If the user isn't logged in or a guest.
     * @throws 403 - If the user is not the creator of the event.
     * @throws 404 - If the event doesn't exist.
     */
    delete: route<MessageResponse, EventCode>("/event/delete/"),
    /**
     * Gets the details of an event, not including availability.
     * @method GET
     * @throws 404 - If the event doesn't exist.
     */
    getDetails: route<EventDetails, EventCode>("/event/get-details/"),
  },
  availability: {
    /**
     * Adds availability for the current user to an event.
     * @method POST
     * @throws 400 name_taken - If the display name is taken.
     * @throws 400 captcha_failed - If the CAPTCHA check fails.
     * @throws 404 - If the event doesn't exist.
     * @throws 409 conflict - If the timeslots don't match the event (e.g. it was just
     * edited).
     */
    add: route<MessageResponse, AvailabilityAddData & CaptchaToken>(
      "/availability/add/",
    ),
    /**
     * Checks if a display name is available for the current user in an event.
     * @method POST
     * @throws 400 name_taken - If the display name is taken.
     * @throws 404 - If the event doesn't exist.
     */
    checkDisplayName: route<MessageResponse, EventDisplayNameData>(
      "/availability/check-display-name/",
    ),
    /**
     * Gets the availability of the current user for an event.
     * @method GET
     * @throws 403 not_participant - If the user hasn't added availability to the event.
     * @throws 404 - If the event doesn't exist.
     */
    getSelf: route<SelfAvailability, EventCode>("/availability/get-self/"),
    /**
     * Gets the availability of all participants for an event.
     * @method GET
     * @throws 404 - If the event doesn't exist.
     */
    getAll: route<AllAvailability, EventCode>("/availability/get-all/"),
    /**
     * Removes the availability of the current user from an event.
     * @method POST
     * @throws 403 not_participant - If the user hasn't added availability to the event.
     * @throws 404 - If the event doesn't exist.
     */
    removeSelf: route<MessageResponse, EventCode>("/availability/remove-self/"),
    /**
     * Removes the availability of a participant from an event.
     * @method POST
     * @throws 401 - If the user isn't logged in or a guest.
     * @throws 403 - If the user is not the creator of the event.
     * @throws 404 - If the event or the participant doesn't exist.
     */
    remove: route<MessageResponse, EventDisplayNameData>(
      "/availability/remove/",
    ),
  },
  dashboard: {
    /**
     * Gets data for the current user's dashboard.
     * @method GET
     */
    get: route<DashboardData>("/dashboard/get/"),
  },
  account: {
    /**
     * Sets the default display name for the current user.
     * @method POST
     */
    setDefaultName: route<MessageResponse, DisplayName>(
      "/account/set-default-name/",
    ),
    /**
     * Removes the default display name for the current user.
     * @method POST
     */
    removeDefaultName: route<MessageResponse>("/account/remove-default-name/"),
    /**
     * Gets a list of the current user's active sessions, including the current session.
     * @method GET
     */
    getActiveSessions: route<ActiveSessionList>("/account/active-sessions/"),
    /**
     * Terminates an active session for the current user.
     * @method POST
     * @throws 400 - If the session is the current session.
     * @throws 404 - If the session doesn't exist.
     */
    terminateSession: route<MessageResponse, SessionId>(
      "/account/terminate-session/",
    ),
    /**
     * Terminates all active sessions for the current user except the current session.
     * @method POST
     */
    pruneSessions: route<MessageResponse>("/account/prune-sessions/"),
    /**
     * Changes the password for the current user account. If `prune_sessions` is true, all
     * other sessions for the user will be removed.
     * @method POST
     * @throws 400 password_incorrect - If the current password is incorrect.
     * @throws 400 password_weak - If the new password is not strong enough.
     * @throws 400 password_reused - If the new password is the same as the old one.
     */
    changePassword: route<MessageResponse, PasswordChangeData>(
      "/account/change-password/",
    ),
    /**
     * Deletes the current user account, including all created events and participation
     * data.
     * @method POST
     * @throws 400 password_incorrect - If the password is incorrect.
     */
    deleteAccount: route<MessageResponse, Password>("/account/delete-account/"),
  },
  guestImport: {
    /**
     * Gets a summary of the guest user's created and participated events.
     * @method GET
     */
    getSummary: route<GuestDataSummary>("/guest-import/get-summary/"),
    /**
     * Gets data about the guest user's created and participated events.
     * @method GET
     */
    getData: route<GuestData>("/guest-import/get-data/"),
    /**
     * Imports the guest user's data into the logged-in user's account, resolving any
     * availability submission conflicts based on the provided choices.
     * @method POST
     * @throws 400 - If the availability choices don't match the guest's submissions.
     * @throws 404 - If there is no guest data to import.
     */
    importData: route<MessageResponse, GuestImportData>(
      "/guest-import/import-data/",
    ),
  },
} as const;
