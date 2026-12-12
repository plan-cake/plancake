from rest_framework import serializers

from api.auth.serializers import NewPasswordField
from api.errors import ErrorCode


class PasswordSerializer(serializers.Serializer):
    password = serializers.CharField(required=True)


class PasswordChangeSerializer(PasswordSerializer):
    new_password = NewPasswordField(required=True)
    prune_sessions = serializers.BooleanField(default=False, required=False)

    def validate(self, data):
        if data["password"] == data["new_password"]:
            raise serializers.ValidationError(
                {
                    "new_password": [
                        "New password must be different from current password."
                    ]
                },
                code=ErrorCode.PASSWORD_REUSED,
            )
        return data


class ActiveSessionSerializer(serializers.Serializer):
    public_id = serializers.UUIDField(required=True)
    device_type = serializers.CharField(required=False, allow_null=True, default=None)
    os_name = serializers.CharField(required=False, allow_null=True, default=None)
    os_version = serializers.CharField(required=False, allow_null=True, default=None)
    client_name = serializers.CharField(required=False, allow_null=True, default=None)
    client_version = serializers.CharField(
        required=False, allow_null=True, default=None
    )
    created_at = serializers.DateTimeField(required=True)
    last_used = serializers.DateTimeField(required=True)
    is_current = serializers.BooleanField(required=True)


class ActiveSessionListSerializer(serializers.Serializer):
    current_session = ActiveSessionSerializer(required=True)
    other_sessions = serializers.ListField(
        child=ActiveSessionSerializer(), required=True, allow_empty=True
    )


class SessionIdSerializer(serializers.Serializer):
    session_id = serializers.UUIDField(required=True)
