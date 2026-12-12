from django.core.validators import RegexValidator
from rest_framework import serializers

from api.errors import ErrorCode
from api.event.utils import is_custom_code_available
from api.settings import MAX_URL_CODE_LENGTH, URL_CODE_FORMAT_REGEX
from api.utils import TimeZoneField


class CustomCodeField(serializers.CharField):
    """
    A custom URL code for an event: checks its length, its characters, and that it's
    available.
    """

    def __init__(self, **kwargs):
        super().__init__(
            max_length=MAX_URL_CODE_LENGTH,
            error_messages={
                "max_length": f"Code must be {MAX_URL_CODE_LENGTH} characters or less."
            },
            **kwargs,
        )
        self.validators.append(
            RegexValidator(
                rf"^{URL_CODE_FORMAT_REGEX}\Z",
                "Code must contain only alphanumeric characters and dashes.",
            )
        )

    def run_validation(self, data=serializers.empty):
        # Runs after the length and character checks, so the database is only queried
        # for a well-formed code
        code = super().run_validation(data)
        if code is not None and not is_custom_code_available(code):
            raise serializers.ValidationError(
                "Code unavailable.", code=ErrorCode.CODE_UNAVAILABLE
            )
        return code


# Defining an object-oriented inheritance structure of serializers for DRY
class CustomCodeSerializer(serializers.Serializer):
    custom_code = CustomCodeField(required=False)


class RequiredCustomCodeSerializer(serializers.Serializer):
    custom_code = CustomCodeField(required=True)


class EventCodeSerializer(serializers.Serializer):
    event_code = serializers.CharField(required=True, max_length=255)


class EventInfoSerializer(serializers.Serializer):
    title = serializers.CharField(required=True, max_length=50)
    timeslots = serializers.ListField(
        child=serializers.DateTimeField(), required=True, allow_empty=False
    )
    time_zone = TimeZoneField(required=True)


class EventCreateSerializer(EventInfoSerializer, CustomCodeSerializer):
    pass


class EventEditSerializer(EventInfoSerializer, EventCodeSerializer):
    pass


class EventDetailSerializer(EventInfoSerializer):
    event_code = serializers.CharField(required=True, max_length=255)
    is_creator = serializers.BooleanField(required=True)
    event_type = serializers.ChoiceField(
        required=True, choices=["Date", "Week", "Calendar"]
    )
    dates = serializers.ListField(
        child=serializers.DateField(), required=True, allow_empty=False
    )
    start_time = serializers.TimeField(required=True)
    end_time = serializers.TimeField(required=True)
