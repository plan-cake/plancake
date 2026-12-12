from rest_framework import serializers

from api.auth.utils import list_failed_criteria, validate_password
from api.errors import ErrorCode

SIX_DIGIT_CODE_FIELD = serializers.RegexField(
    regex=r"^\d{6}$",
    required=True,
    min_length=6,
    max_length=6,
)


class NewPasswordField(serializers.CharField):
    """A password being set (registering, resetting, changing): must be strong."""

    def run_validation(self, data=serializers.empty):
        password = super().run_validation(data)
        is_strong, criteria = validate_password(password)
        if not is_strong:
            raise serializers.ValidationError(
                list_failed_criteria(criteria), code=ErrorCode.PASSWORD_WEAK
            )
        return password


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)


class RegisterAccountSerializer(EmailSerializer):
    password = NewPasswordField(required=True)


class VerificationCodeSerializer(EmailSerializer):
    verification_code = SIX_DIGIT_CODE_FIELD


class PasswordResetTokenSerializer(serializers.Serializer):
    reset_token = serializers.CharField(required=True)


class LoginSerializer(EmailSerializer):
    # Not a `NewPasswordField`: existing passwords may predate the strength rules
    password = serializers.CharField(required=True)
    remember_me = serializers.BooleanField(default=False, required=False)


class PasswordResetSerializer(PasswordResetTokenSerializer):
    new_password = NewPasswordField(required=True)
    prune_sessions = serializers.BooleanField(default=False, required=False)


class AccountDetailsSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    default_display_name = serializers.CharField(
        required=True, allow_null=True, max_length=25
    )
