import random
import string
from calendar import monthrange
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import IntegrityError
from rest_framework.exceptions import ValidationError

from api.errors import ErrorCode
from api.models import UrlCode, UserEvent
from api.settings import (
    MAX_CALENDAR_EVENT_DAYS,
    MAX_DATE_TIME_EVENT_DAYS,
    RAND_URL_CODE_ATTEMPTS,
    RAND_URL_CODE_LENGTH,
    URL_CODE_TOUCH_INTERVAL_SECONDS,
)
from api.utils import prefetch_timeslots

RESERVED_URL_CODES = [
    "api",
    "dashboard",
    "forgot-password",
    "guest-import",
    "legal",
    "login",
    "new-event",
    "settings",
    "reset-password",
    "register",
    "verify-email",
    "version-history",
]

def check_code_available(code):
    try:
        UrlCode.objects.get(url_code__iexact=code)
        return False
    except UrlCode.DoesNotExist:
        pass

    return True


def create_url_code(url_code, user_event):
    """
    Creates the event's `UrlCode`. Call inside the transaction that creates the event.

    The serializer already checked that the code is free, but another request can take
    it in between. The unique constraint then fails, and this raises a 400, not a 500
    (rolling back the transaction with the event).
    """
    try:
        UrlCode.objects.create(url_code=url_code, user_event=user_event)
    except IntegrityError:
        raise ValidationError(
            {"custom_code": ["Code unavailable."]}, code=ErrorCode.CODE_UNAVAILABLE
        )


def is_custom_code_available(code):
    return code.lower() not in RESERVED_URL_CODES and check_code_available(code)


ALLOWED_URL_CODE_CHARS = "".join(
    [c for c in string.ascii_lowercase + string.digits if c not in "Il1O0"]
)


class UrlCodeExhaustedError(Exception):
    """
    No unused random URL code was found within `RAND_URL_CODE_ATTEMPTS` tries.

    This isn't a client error, so it isn't an API exception: let it propagate, and the
    exception handler logs it and returns a 500.
    """


def generate_code():
    """
    Returns a random, unused URL code.

    Raises `UrlCodeExhaustedError` if every attempt collides with an existing code.
    """

    def generate_random_string():
        return "".join(
            # Using SystemRandom() is "cryptographically more secure"
            random.SystemRandom().choices(
                ALLOWED_URL_CODE_CHARS, k=RAND_URL_CODE_LENGTH
            )
        )

    code = generate_random_string()
    for _ in range(RAND_URL_CODE_ATTEMPTS):
        if check_code_available(code):
            return code
        code = generate_random_string()
    raise UrlCodeExhaustedError(
        f"Failed to generate a unique URL code in {RAND_URL_CODE_ATTEMPTS} attempts."
    )


def check_timeslot_times(timeslots):
    for timeslot in timeslots:
        if (
            timeslot.minute % 15 != 0
            or timeslot.second != 0
            or timeslot.microsecond != 0
        ):
            return False
    return True


def get_latest_date_local(today_local: date) -> date:
    """
    Returns the latest date an event can include, which is the end of the same month
    next year. This matches the range shown by the frontend date picker.
    """
    latest_year = today_local.year + 1
    latest_day = monthrange(latest_year, today_local.month)[1]
    return date(latest_year, today_local.month, latest_day)


def raise_timeslot_errors(messages: list[str]):
    """Raises a 400 on the `timeslots` field if there are any messages."""
    if messages:
        raise ValidationError({"timeslots": messages})


def validate_date_timeslots(
    timeslots: list[datetime],
    earliest_date_local: date,
    today_local: date,
    user_time_zone: str,
    editing: bool = False,
):
    """
    Validates timeslots for a date event, raising a `ValidationError` if invalid.

    The editing parameter determines the error message given if start_date is too early.
    """
    if not timeslots:
        raise_timeslot_errors(["At least one timeslot is required."])

    user_tz = ZoneInfo(user_time_zone)
    dates = set()
    start_date = None
    end_date = None
    min_timeslot = None
    for ts in timeslots:
        dates.add(ts.astimezone(user_tz).date())
        if start_date is None or ts.astimezone(user_tz).date() < start_date:
            start_date = ts.astimezone(user_tz).date()
        if end_date is None or ts.astimezone(user_tz).date() > end_date:
            end_date = ts.astimezone(user_tz).date()
        if min_timeslot is None or ts < min_timeslot:
            min_timeslot = ts

    errors = []
    add_error = errors.append

    # The earliest date allowed is "today" in the user's local time zone, which is why
    # this uses a time zone conversion instead of UTC
    if start_date < earliest_date_local:
        if editing:
            add_error(
                "Event cannot start earlier than today, or be moved earlier if already before today."
            )
        else:
            add_error("Event must start today or in the future.")
    if len(dates) > MAX_DATE_TIME_EVENT_DAYS:
        add_error(f"Max event length is {MAX_DATE_TIME_EVENT_DAYS} days.")
    if end_date > get_latest_date_local(today_local):
        add_error("Event cannot end later than the end of this month next year.")

    if not check_timeslot_times(timeslots):
        add_error("Timeslots must be on 15-minute intervals.")

    raise_timeslot_errors(errors)


def validate_weekday_timeslots(timeslots):
    """Validates timeslots for a week event, raising a `ValidationError` if invalid."""
    if not timeslots:
        raise_timeslot_errors(["At least one timeslot is required."])

    if not check_timeslot_times(timeslots):
        raise_timeslot_errors(["Timeslots must be on 15-minute intervals."])


def validate_calendar_timeslots(
    timeslots: list[datetime],
    earliest_date_local: date,
    today_local: date,
    editing: bool = False,
):
    """
    Validates timeslots for a calendar event, raising a `ValidationError` if invalid.

    The editing parameter determines the error message given if start_date is too early.
    """
    if not timeslots:
        raise_timeslot_errors(["At least one timeslot is required."])

    dates = set()
    start_date = None
    end_date = None
    for ts in timeslots:
        dates.add(ts.date())
        if start_date is None or ts.date() < start_date:
            start_date = ts.date()
        if end_date is None or ts.date() > end_date:
            end_date = ts.date()

    errors = []
    add_error = errors.append

    # The earliest date allowed is "today" in the user's local time zone, which is why
    # this uses a time zone conversion instead of UTC
    if start_date < earliest_date_local:
        if editing:
            add_error(
                "Event cannot start earlier than today, or be moved earlier if already before today."
            )
        else:
            add_error("Event must start today or in the future.")
    if len(dates) > MAX_CALENDAR_EVENT_DAYS:
        add_error(f"Max event length is {MAX_CALENDAR_EVENT_DAYS} days.")
    if end_date > get_latest_date_local(today_local):
        add_error("Event cannot end later than the end of this month next year.")

    raise_timeslot_errors(errors)


def event_lookup_prefetch(event_code: str):
    """
    Looks up an event by its URL code.

    Also loads the URL code and prefetches the event's timeslots for efficiency.
    """
    event = UserEvent.objects.select_related("url_code").get(
        url_code__url_code__iexact=event_code
    )
    prefetch_timeslots([event])
    return event


def js_weekday(weekday: int) -> int:
    """
    Converts a Python weekday (0 = Monday) to a JavaScript weekday (0 = Sunday).
    """
    return (weekday + 1) % 7


def touch_url_code(url_code: UrlCode):
    """
    Updates the last_used timestamp for a URL code.

    The write is skipped if the code was last used within
    `URL_CODE_TOUCH_INTERVAL_SECONDS`.
    """
    touch_due = url_code.last_used < datetime.now() - timedelta(
        seconds=URL_CODE_TOUCH_INTERVAL_SECONDS
    )
    if touch_due:
        url_code.save(update_fields=["last_used"])
