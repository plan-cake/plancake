"""
API errors, formatted by drf-standardized-errors and returned as:

    {
        "type": "validation_error" | "client_error" | "server_error",
        "errors": [
            {"code": "<code>", "detail": "<message>", "attr": "<field>" | null},
            ...
        ],
    }

- `attr` is the input field the error is about (`"timeslots.0"` for nested fields), or
  `null` for an error that isn't about one field.
- `code` is DRF's code for the error (`required`, `not_found`, `throttled`, ...) or an
  `ErrorCode` passed with `code=`.

How to raise an error: raise a DRF exception (`ValidationError`, `NotFound`,
`PermissionDenied`, ...) or one of the classes below, and the handler formats it. Never
build an error `Response` by hand. A bug or unexpected state can just raise; it's
logged and returned as a 500.

Validation errors that need a specific code pass it inline:

    raise ValidationError({"display_name": ["Name is taken."]}, code=ErrorCode.NAME_TAKEN)

Inside a serializer's `validate_<field>`, leave out the field name; DRF fills it in:

    raise serializers.ValidationError("Name is taken.", code=ErrorCode.NAME_TAKEN)

Leave out the field (`ValidationError("...", code=...)` in a view) for an error that
isn't about one field.

Errors that never reach a DRF view (unmatched URLs, crashes in middleware) are covered by
`not_found_handler` and `server_error_handler`.
"""

import logging
import math
from dataclasses import asdict
from enum import StrEnum

from django.db import DatabaseError
from django.http import JsonResponse
from drf_standardized_errors.handler import ExceptionHandler
from drf_standardized_errors.types import (
    CLIENT_ERROR,
    SERVER_ERROR,
    Error,
    ErrorResponse,
)
from rest_framework import exceptions, status
from rest_framework.status import is_server_error

logger = logging.getLogger("api")

SERVER_ERROR_MESSAGE = "Server Error (500)"


class ErrorCode(StrEnum):
    """
    A list of custom codes that are returned (on top of the built-in ones).

    Documentation on built-in codes can be found here:
    https://www.django-rest-framework.org/api-guide/exceptions/)
    """

    SERVICE_UNAVAILABLE = "service_unavailable"
    CONFLICT = "conflict"
    CAPTCHA_FAILED = "captcha_failed"
    NOT_PARTICIPANT = "not_participant"
    NAME_TAKEN = "name_taken"
    CODE_UNAVAILABLE = "code_unavailable"
    PASSWORD_INCORRECT = "password_incorrect"
    PASSWORD_REUSED = "password_reused"
    PASSWORD_WEAK = "password_weak"
    INVALID_RESET_TOKEN = "invalid_reset_token"


# ---------------------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------------------


class InternalError(exceptions.APIException):
    """
    A 500 for a state that should never happen (e.g. an event with no timeslots).
    """

    default_detail = SERVER_ERROR_MESSAGE


class ServiceUnavailable(exceptions.APIException):
    """
    A 503 for a dependency that's down or failing (e.g. Redis, the CAPTCHA provider),
    where retrying later may work. DRF doesn't ship one.
    """

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service temporarily unavailable, try again later."
    default_code = ErrorCode.SERVICE_UNAVAILABLE


class Conflict(exceptions.APIException):
    """
    A 409 for a request that conflicts with the current state (e.g. availability for
    timeslots that were removed when the event was edited). DRF doesn't ship one.
    """

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The request conflicts with the current state."
    default_code = ErrorCode.CONFLICT


class EventNotFound(exceptions.NotFound):
    default_detail = "Event not found."


class NotEventCreator(exceptions.PermissionDenied):
    default_detail = "User must be event creator."


class NotParticipant(exceptions.PermissionDenied):
    """A 403 for an action that needs the user to have added availability first."""

    default_detail = "User has not participated in this event."
    default_code = ErrorCode.NOT_PARTICIPANT


class RateLimited(exceptions.Throttled):
    """
    A 429 that keeps the throttle scope's own message.

    DRF's `Throttled` appends "Expected available in N seconds." to the message whenever
    `wait` is given, so `wait` is set after initialization. The handler still sends it
    as the `Retry-After` header.
    """

    def __init__(self, message, wait=None):
        super().__init__(detail=message)
        self.wait = None if wait is None else max(1, math.ceil(wait))


# ---------------------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------------------


class ApiExceptionHandler(ExceptionHandler):
    """
    drf-standardized-errors' handler, which also reports unexpected exceptions to the
    `api` logger so they reach the Discord webhook. The library already logs the
    traceback to `django.request`, and returns a generic 500 without the exception's
    details.
    """

    def report_exception(self, exc, response):
        super().report_exception(exc, response)
        # Only crashes: deliberate API errors (and Django's `Http404`, which the library
        # converts to a 404) aren't reported
        crashed = not isinstance(self.exc, exceptions.APIException)
        if crashed and is_server_error(response.status_code):
            request = self.context.get("request")
            where = f"{request.method} {request.path}" if request else "unknown"
            if isinstance(self.exc, DatabaseError):
                logger.db_error(f"{self.exc!r} in {where}")
            else:
                logger.error("Unhandled exception in %s: %r", where, self.exc)


def exception_json_response(exc: exceptions.APIException) -> JsonResponse:
    """
    The error response for an exception, for code outside a DRF view (Django handlers,
    plain Django views like SSE streams) where the exception handler doesn't run.

    Only for exceptions with a single message and no field, like `ServiceUnavailable`.
    """
    error_type = SERVER_ERROR if exc.status_code >= 500 else CLIENT_ERROR
    error = Error(code=exc.get_codes(), detail=str(exc.detail), attr=None)
    body = asdict(ErrorResponse(error_type, [error]))
    return JsonResponse(body, status=exc.status_code)


def not_found_handler(request, exception=None):
    """Django `handler404`, so unmatched URLs return JSON instead of an HTML page."""
    return exception_json_response(exceptions.NotFound())


def bad_request_handler(request, exception=None):
    """Django `handler400` (e.g. a disallowed Host header), as JSON instead of HTML."""
    return exception_json_response(exceptions.ParseError("Bad request."))


def permission_denied_handler(request, exception=None):
    """Django `handler403`, as JSON instead of HTML."""
    return exception_json_response(exceptions.PermissionDenied())


def server_error_handler(request):
    """Django `handler500`, so errors outside DRF views return JSON instead of HTML."""
    return exception_json_response(InternalError())
