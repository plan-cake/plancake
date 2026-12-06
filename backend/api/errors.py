"""
Every error response has this shape:

    {
        "error": {"general" | "<field>": ["message", ...]},
        "code": "<ErrorCode>",
        "status": <HTTP status code>,
    }

`api_exception_handler` turns all api errors into the above error response shape before
returning it back to the frontend. All errors the backend can throw are lists inside
the ErrorCode class.

Errors that never reach a DRF view (unmatched URLs, crashes in middleware) are covered by
`not_found_handler` and `server_error_handler`.
"""

import logging
import math
from enum import StrEnum

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.db import DatabaseError
from django.http import Http404, JsonResponse
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import exception_handler as drf_exception_handler
from rest_framework.views import set_rollback

logger = logging.getLogger("api")

GENERAL = "general"
GENERIC_ERROR_MESSAGE = "An unknown error has occurred."


class ErrorCode(StrEnum):
    """
    Every `code` the API can return.

    The broad codes are DRF's own `default_code`s, so built-in exceptions need no
    mapping. The specific codes exist only because a client treats that case
    differently.
    """

    # Broad codes (DRF has predefined exeption classes for these errors)
    ERROR = "error"
    INVALID = "invalid"
    PARSE_ERROR = "parse_error"
    UNSUPPORTED_MEDIA_TYPE = "unsupported_media_type"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    NOT_AUTHENTICATED = "not_authenticated"
    PERMISSION_DENIED = "permission_denied"
    NOT_FOUND = "not_found"
    THROTTLED = "throttled"
    SERVICE_UNAVAILABLE = "service_unavailable"

    # Specific codes (exception classes defined in next section)
    CAPTCHA_FAILED = "captcha_failed"
    NOT_PARTICIPANT = "not_participant"
    NAME_TAKEN = "name_taken"
    CODE_UNAVAILABLE = "code_unavailable"
    PASSWORD_INCORRECT = "password_incorrect"
    PASSWORD_REUSED = "password_reused"
    PASSWORD_WEAK = "password_weak"
    INVALID_RESET_TOKEN = "invalid_reset_token"

# Maps Django's own exceptions to ErrorCode
_CODE_BY_STATUS = {
    status.HTTP_400_BAD_REQUEST: ErrorCode.INVALID,
    status.HTTP_401_UNAUTHORIZED: ErrorCode.NOT_AUTHENTICATED,
    status.HTTP_403_FORBIDDEN: ErrorCode.PERMISSION_DENIED,
    status.HTTP_404_NOT_FOUND: ErrorCode.NOT_FOUND,
    status.HTTP_405_METHOD_NOT_ALLOWED: ErrorCode.METHOD_NOT_ALLOWED,
    status.HTTP_415_UNSUPPORTED_MEDIA_TYPE: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
    status.HTTP_429_TOO_MANY_REQUESTS: ErrorCode.THROTTLED,
    status.HTTP_503_SERVICE_UNAVAILABLE: ErrorCode.SERVICE_UNAVAILABLE,
}


# ---------------------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------------------


class InternalError(exceptions.APIException):
    """
    A 500 for a state that should never happen (e.g. an event with no timeslots).

    Log the details before raising; the client only sees the generic message. A bug that
    raises on its own doesn't need this, since the handler logs it and returns a 500.
    DRF's `APIException` already defaults to 500 with the `error` code, so this only
    swaps in the API's generic message.
    """

    default_detail = GENERIC_ERROR_MESSAGE


class ServiceUnavailable(exceptions.APIException):
    """
    A 503 for a dependency that's down or failing (e.g. Redis, the CAPTCHA provider),
    where retrying later may work. DRF doesn't ship one.
    """

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service temporarily unavailable, try again later."
    default_code = ErrorCode.SERVICE_UNAVAILABLE


class EventNotFound(exceptions.NotFound):
    default_detail = "Event not found."


class NotEventCreator(exceptions.PermissionDenied):
    default_detail = "User must be event creator."


class RateLimited(exceptions.Throttled):
    """
    A 429 that keeps the throttle scope's own message.

    DRF's `Throttled` appends "Expected available in N seconds." to the message whenever
    `wait` is given, so `wait` is set after initialization. DRF's handler still sends it
    as the `Retry-After` header.
    """

    def __init__(self, message, wait=None):
        super().__init__(detail=message)
        self.wait = None if wait is None else max(1, math.ceil(wait))


class SpecificValidationError(exceptions.ValidationError):
    """
    A 400 `ValidationError` with a specific code, on a single key of the error body.

    Subclasses set:
    - `field`: the key the messages go under. Use an input field's name (e.g.
      `"display_name"`) to show the error on that input, or `GENERAL` for an error
      that isn't about one field.
    - `default_detail`: the message used when none is given.
    - `default_code`: the `ErrorCode` the response carries.

    Both the message and the field can be overridden per raise, e.g.
    `PasswordWeak(messages, field="password")`.
    """

    field = GENERAL

    def __init__(self, message=None, *, field=None):
        messages = self.default_detail if message is None else message
        if isinstance(messages, str):
            messages = [messages]
        super().__init__({field or self.field: list(messages)})


class CaptchaFailed(SpecificValidationError):
    field = GENERAL
    default_detail = "CAPTCHA verification failed."
    default_code = ErrorCode.CAPTCHA_FAILED


class NotParticipant(SpecificValidationError):
    field = GENERAL
    default_detail = "User has not participated in this event."
    default_code = ErrorCode.NOT_PARTICIPANT


class NameTaken(SpecificValidationError):
    field = "display_name"
    default_detail = "Name is taken."
    default_code = ErrorCode.NAME_TAKEN


class CodeUnavailable(SpecificValidationError):
    field = "custom_code"
    default_detail = "Code unavailable."
    default_code = ErrorCode.CODE_UNAVAILABLE


class PasswordIncorrect(SpecificValidationError):
    field = "password"
    default_detail = "Incorrect password."
    default_code = ErrorCode.PASSWORD_INCORRECT


class PasswordReused(SpecificValidationError):
    field = "new_password"
    default_detail = "New password must be different from current password."
    default_code = ErrorCode.PASSWORD_REUSED


class PasswordWeak(SpecificValidationError):
    """Raise with the failed criteria, e.g. `PasswordWeak(list_failed_criteria(c))`."""

    field = "new_password"
    default_detail = "Password is too weak."
    default_code = ErrorCode.PASSWORD_WEAK


class InvalidResetToken(SpecificValidationError):
    field = "reset_token"
    default_detail = "Invalid token."
    default_code = ErrorCode.INVALID_RESET_TOKEN


# ---------------------------------------------------------------------------------------
# Formatting
# ---------------------------------------------------------------------------------------


def format_errors(errors) -> dict[str, list[str]]:
    """
    Converts exception or serializer error details into flat `{field: [messages]}` lists.

    - A single message or a list of messages goes under `general`.
    - `{"detail": ...}` and DRF's `non_field_errors` go under `general`.
    - Nested errors from list or nested serializer fields, like
      `{"timeslots": {0: ["Invalid."]}}`, become `{"timeslots": ["Item 1: Invalid."]}`.
    """
    if not isinstance(errors, dict):
        return {GENERAL: _flatten(errors)}

    formatted: dict[str, list[str]] = {}
    for field, value in errors.items():
        key = str(field)
        if key in ("detail", api_settings.NON_FIELD_ERRORS_KEY):
            key = GENERAL
        formatted.setdefault(key, []).extend(_flatten(value))
    return formatted


def _flatten(value, prefix="") -> list[str]:
    if isinstance(value, dict):
        messages = []
        for key, nested in value.items():
            label = f"Item {int(key) + 1}" if str(key).isdigit() else str(key)
            messages.extend(_flatten(nested, f"{prefix}{label}: "))
        return messages
    if isinstance(value, (list, tuple)):
        return [message for item in value for message in _flatten(item, prefix)]
    return [f"{prefix}{value}"]


def _flatten_codes(codes) -> set[str]:
    if isinstance(codes, dict):
        return {code for nested in codes.values() for code in _flatten_codes(nested)}
    if isinstance(codes, (list, tuple)):
        return {code for item in codes for code in _flatten_codes(item)}
    return {str(codes)}


def _as_error_code(value) -> ErrorCode | None:
    try:
        return ErrorCode(value)
    except ValueError:
        return None


def resolve_code(exc: exceptions.APIException) -> ErrorCode:
    """
    Picks the single top-level `code` for an exception.

    1. If every message shares one code and it's an `ErrorCode`, use it.
    2. Otherwise, the exception's `default_code`, if it's an `ErrorCode`.
    3. Otherwise, the broad code for its HTTP status.
    """
    codes = _flatten_codes(exc.get_codes())
    if len(codes) == 1 and (code := _as_error_code(codes.pop())):
        return code
    if code := _as_error_code(getattr(exc, "default_code", None)):
        return code
    return _CODE_BY_STATUS.get(exc.status_code, ErrorCode.ERROR)


def error_body(errors, code: ErrorCode, status_code: int) -> dict:
    """Builds the contract body from raw error details, a code and the HTTP status."""
    return {"error": format_errors(errors), "code": str(code), "status": status_code}


def exception_body(exc: exceptions.APIException) -> dict:
    """Builds the contract body for a DRF exception."""
    return error_body(exc.detail, resolve_code(exc), exc.status_code)


def generic_error_body() -> dict:
    return error_body(
        GENERIC_ERROR_MESSAGE, ErrorCode.ERROR, status.HTTP_500_INTERNAL_SERVER_ERROR
    )


def error_json_response(body: dict) -> JsonResponse:
    """A plain Django `JsonResponse` for a contract body, with the status it names."""
    return JsonResponse(body, status=body["status"])


# ---------------------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------------------


def log_unexpected_exception(exc: Exception, request=None) -> None:
    """Logs an exception that isn't part of the error contract, with its traceback."""
    if isinstance(exc, DatabaseError):
        logger.db_error(exc, exc_info=exc)
        return
    where = f"{request.method} {request.path}" if request is not None else "unknown"
    logger.error("Unhandled exception in %s: %r", where, exc, exc_info=exc)


def api_exception_handler(exc, context):
    """
    DRF `EXCEPTION_HANDLER`: turns every exception raised in a DRF view into the API's
    error contract.

    DRF's default handler still runs first, so it sets the status, the `Retry-After` and
    `WWW-Authenticate` headers, and rolls back the transaction. Exceptions DRF doesn't
    handle are logged and become a JSON 500, even with `DEBUG=True`.
    """
    # Mirror DRF's conversion, so the body is built from the same exception it used
    if isinstance(exc, Http404):
        exc = exceptions.NotFound(*exc.args)
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied(*exc.args)

    response = drf_exception_handler(exc, context)
    if response is not None:
        response.data = exception_body(exc)
        return response

    log_unexpected_exception(exc, context.get("request"))
    set_rollback()
    body = generic_error_body()
    return Response(body, status=body["status"])


def not_found_handler(request, exception=None):
    """Django `handler404`, so unmatched URLs return JSON instead of an HTML page."""
    return error_json_response(
        error_body("Not found.", ErrorCode.NOT_FOUND, status.HTTP_404_NOT_FOUND)
    )


def server_error_handler(request):
    """Django `handler500`, so errors outside DRF views return JSON instead of HTML."""
    return error_json_response(generic_error_body())
