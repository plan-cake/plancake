import logging
import uuid
from datetime import datetime, timedelta
from secrets import token_urlsafe

import bcrypt
from django.db import transaction
from rest_framework.response import Response

from api.auth.serializers import (
    AccountDetailsSerializer,
    EmailSerializer,
    LoginSerializer,
    PasswordResetSerializer,
    PasswordResetTokenSerializer,
    RegisterAccountSerializer,
    VerificationCodeSerializer,
)
from api.auth.utils import (
    attempt_verification_code,
    generate_verification_code,
    hash_reset_token,
    invalid_verification_code_response,
    list_failed_criteria,
    password_reset_code_queryset,
    validate_password,
)
from api.decorators import (
    api_endpoint,
    check_auth,
    require_account_auth,
    require_captcha,
    validate_json_input,
    validate_output,
)
from api.models import (
    PasswordResetCode,
    PasswordResetToken,
    UnverifiedUserAccount,
    UserAccount,
    UserLogin,
    UserSession,
)
from api.settings import (
    ACCOUNT_COOKIE_NAME,
    EMAIL_CODE_EXP_SECONDS,
    PWD_RESET_CODE_EXP_SECONDS,
    PWD_RESET_TOKEN_EXP_SECONDS,
    ThrottleScopes,
)
from api.utils import (
    EmailTemplateKey,
    MessageOutputSerializer,
    authenticate,
    check_rate_limit,
    delete_session_cookie,
    finalize_auth_response,
    get_client_ip_address,
    get_client_user_agent,
    prune_account_sessions,
    send_templated_email,
    set_session_cookie,
)

logger = logging.getLogger("api")


@api_endpoint("POST")
@validate_json_input(RegisterAccountSerializer)
@require_captcha
@validate_output(MessageOutputSerializer)
def register(request):
    """
    Registers a new user account as an "unverified user" that cannot be used until the
    email address is verified.

    If the email address is available, it will send an email with a code to verify.

    If the email address is already used for an unverified user, it will update the
    verification code and send a new email.

    If the email address is already used for an account and verified, it will let the user
    know that via email.
    """
    email = request.validated_data.get("email")
    password = request.validated_data.get("password")

    # Validate the password first
    is_strong, criteria = validate_password(password)
    if not is_strong:
        return Response(
            {"error": {"password": list_failed_criteria(criteria)}}, status=400
        )

    check_rate_limit(request, ThrottleScopes.USER_ACCOUNT_CREATION)

    pwd_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

    # Check if the email already exists
    if UserAccount.objects.filter(email=email).exists():
        logger.info("Email %s is already in use!", email)
        send_templated_email(
            to_email=email,
            template_key=EmailTemplateKey.EMAIL_IN_USE,
            context={},
        )
    else:
        # Create an unverified user account
        ver_code = generate_verification_code()
        with transaction.atomic():
            UnverifiedUserAccount.objects.filter(email=email).delete()
            UnverifiedUserAccount.objects.create(
                verification_code=ver_code,
                email=email,
                password_hash=pwd_hash,
            )
        logger.debug("Verification code for %s: %s", email, ver_code)

        send_templated_email(
            to_email=email,
            template_key=EmailTemplateKey.EMAIL_VERIFICATION_CODE,
            context={"code": ver_code},
        )

    return Response(
        {"message": ["An email has been sent to your address for verification."]},
        status=200,
    )


@api_endpoint("POST")
@validate_json_input(EmailSerializer)
@validate_output(MessageOutputSerializer)
def resend_register_email(request):
    """
    Attempts to resend the verification email for an unverified user account.

    If the email address is either already used for a verified user account, or not
    associated with an unverified user account, nothing will happen.

    Ideally, the frontend would not allow the user to call this endpoint if the
    verification code would already have expired. Instead, the user should be prompted to
    register again.
    """
    email = request.validated_data.get("email")

    check_rate_limit(request, ThrottleScopes.RESEND_EMAIL)

    try:
        unverified_user = UnverifiedUserAccount.objects.get(
            email=email,
            created_at__gte=datetime.now() - timedelta(seconds=EMAIL_CODE_EXP_SECONDS),
        )
        logger.debug(
            "Verification code for %s: %s",
            email,
            unverified_user.verification_code,
        )

        send_templated_email(
            to_email=email,
            template_key=EmailTemplateKey.EMAIL_VERIFICATION_CODE,
            context={"code": unverified_user.verification_code},
        )

    except UnverifiedUserAccount.DoesNotExist:
        logger.info("Unverified user with email %s does not exist!", email)

    return Response({"message": ["Verification email resent."]}, status=200)


@api_endpoint("POST")
@validate_json_input(VerificationCodeSerializer)
@validate_output(MessageOutputSerializer)
def verify_email(request):
    """
    Verifies an unverified user account given an email and verification code.

    If the given information is valid, it creates a verified user account with the
    information given when initially registering.

    This endpoint does NOT automatically log in the user after verifying.
    """
    email = request.validated_data.get("email")
    ver_code = request.validated_data.get("verification_code")

    check_rate_limit(request, ThrottleScopes.CODE_CHECK)

    with transaction.atomic():
        unverified_user = attempt_verification_code(
            UnverifiedUserAccount.objects.filter(
                email=email,
                created_at__gte=datetime.now()
                - timedelta(seconds=EMAIL_CODE_EXP_SECONDS),
            ),
            ver_code,
        )
        if unverified_user is None:
            logger.info("Verification code or email is invalid for %s.", email)
            return invalid_verification_code_response()

        # Create the user account
        UserAccount.objects.create(
            email=unverified_user.email,
            password_hash=unverified_user.password_hash,
            is_guest=False,
        )
        # Delete the unverified user account
        unverified_user.delete()
    logger.info("Account successfully created for %s.", email)

    return Response({"message": ["Email verified successfully."]}, status=200)


@api_endpoint("POST")
@validate_json_input(LoginSerializer)
@validate_output(AccountDetailsSerializer)
def login(request):
    """
    Logs in a user account by creating a session token and setting it as a cookie.

    If "remember_me" is true, the session token will have a significantly longer (but not
    infinite) expiration time.
    """
    email = request.validated_data.get("email")
    password = request.validated_data.get("password")
    remember_me = request.validated_data.get("remember_me")

    # Check if the user is already logged in. An expired account cookie is ignored here,
    # since logging in replaces it.
    auth = authenticate(request, allow_guest=False)
    if auth.session:
        logger.info("User %s is already logged in.", auth.session.user_account.email)
        response = Response(
            {"error": {"general": ["You are already logged in."]}}, status=400
        )
        return finalize_auth_response(response, auth)

    check_rate_limit(request, ThrottleScopes.LOGIN)

    BAD_AUTH_RESPONSE = Response(
        {"error": {"general": ["Email or password is incorrect."]}}, status=400
    )  # To ensure consistency

    try:
        user = UserAccount.objects.get(email=email)
        if not bcrypt.checkpw(password.encode(), user.password_hash.encode()):
            logger.info("Login failed for %s: Incorrect password.", email)
            return BAD_AUTH_RESPONSE

        session_token = str(uuid.uuid4())
        ip_address = get_client_ip_address(request)
        user_agent = get_client_user_agent(request)
        with transaction.atomic():
            UserSession.objects.create(
                session_token=session_token,
                user_account=user,
                is_extended=remember_me,
                ip_address=ip_address,
                user_agent_raw=user_agent,
            )
            UserLogin.objects.create(
                user_account=user, ip_address=ip_address, user_agent_raw=user_agent
            )
        logger.debug("Session token for %s: %s", email, session_token)

    except UserAccount.DoesNotExist:
        logger.info("Login failed for %s: User does not exist.", email)
        return BAD_AUTH_RESPONSE

    response = Response(
        {
            "email": user.email,
            "default_display_name": user.default_display_name,
        },
        status=200,
    )
    set_session_cookie(response, ACCOUNT_COOKIE_NAME, session_token, remember_me)
    return response


@api_endpoint("GET")
@require_account_auth
@validate_output(AccountDetailsSerializer)
def check_account_auth(request):
    """
    Checks if the client is authenticated with a user account.

    This endpoint also returns settings and details about the user account.
    """
    user = request.user
    return Response(
        {
            "email": user.email,
            "default_display_name": user.default_display_name,
        },
        status=200,
    )


@api_endpoint("POST")
@validate_json_input(EmailSerializer)
@require_captcha
@validate_output(MessageOutputSerializer)
def start_password_reset(request):
    """
    Starts the password reset process by sending a password reset code to the specified
    email.

    If the email address is not associated with a user account, nothing will happen.

    To resend the email, this endpoint can be called again with the same input. A new
    verification code will be generated and the old one invalidated.
    """
    email = request.validated_data.get("email")

    check_rate_limit(request, ThrottleScopes.PASSWORD_RESET)

    try:
        user = UserAccount.objects.get(email=email)
        ver_code = generate_verification_code()
        with transaction.atomic():
            PasswordResetToken.objects.filter(user_account=user).delete()

            PasswordResetCode.objects.update_or_create(
                user_account=user,
                defaults={
                    "verification_code": ver_code,
                    "failed_attempts": 0,
                    "created_at": datetime.now(),
                },
            )
        logger.debug("Password reset code for %s: %s", email, ver_code)

        send_templated_email(
            to_email=email,
            template_key=EmailTemplateKey.PASSWORD_RESET_CODE,
            context={"code": ver_code},
        )

    except UserAccount.DoesNotExist:
        logger.info("Password reset failed for %s: User does not exist.", email)

    return Response(
        {
            "message": [
                "An email has been sent to your address with password reset instructions."
            ]
        },
        status=200,
    )


@api_endpoint("POST")
@check_auth
@validate_json_input(VerificationCodeSerializer)
@validate_output(PasswordResetTokenSerializer)
def check_password_reset_code(request):
    """
    Validates the provided password reset code for the account associated with the
    provided email address.

    If the code is correct, it will be deleted in the database and a password reset token
    is created and returned.
    """
    user = request.user
    email = request.validated_data.get("email")
    ver_code = request.validated_data.get("verification_code")

    check_rate_limit(request, ThrottleScopes.CODE_CHECK)

    if user is not None and not user.is_guest and user.email != email:
        logger.info(
            "Password reset code check failed: Authenticated user email %s does not match provided email %s.",
            user.email,
            email,
        )
        # It's okay to say the email does not match because the user is already
        # authenticated.
        return Response(
            {"error": {"email": ["Provided email does not match account."]}},
            status=400,
        )

    with transaction.atomic():
        ver_code_obj = attempt_verification_code(
            PasswordResetCode.objects.select_related("user_account").filter(
                user_account__email=email,
                created_at__gte=datetime.now()
                - timedelta(seconds=PWD_RESET_CODE_EXP_SECONDS),
            ),
            ver_code,
        )
        if ver_code_obj is None:
            logger.info(
                "Password reset code check failed for %s: Invalid or expired verification code.",
                email,
            )
            return invalid_verification_code_response()

        reset_token = token_urlsafe(32)
        PasswordResetToken.objects.update_or_create(
            user_account=ver_code_obj.user_account,
            defaults={
                "token_hash": hash_reset_token(reset_token),
                "created_at": datetime.now(),
            },
        )

        ver_code_obj.delete()

    return Response({"reset_token": reset_token}, status=200)


@api_endpoint("POST")
@check_auth
@validate_json_input(PasswordResetSerializer)
@validate_output(MessageOutputSerializer)
def reset_password(request):
    """
    Resets the password for a user account given a valid password reset token.

    If "prune_sessions" is true, all active sessions for this account will be removed,
    unless the user is logged into an account. If that is the case, the current session
    will be preserved.
    """
    user = request.user
    reset_token = request.validated_data.get("reset_token")
    new_password = request.validated_data.get("new_password")
    prune_sessions = request.validated_data.get("prune_sessions")

    is_strong, criteria = validate_password(new_password)
    if not is_strong:
        logger.info("Password reset failed: Invalid new password.")
        return Response(
            {"error": {"new_password": list_failed_criteria(criteria)}}, status=400
        )

    INVALID_TOKEN_RESPONSE = Response(
        {"error": {"reset_token": ["Invalid token."]}}, status=400
    )

    with transaction.atomic():
        token_obj = (
            PasswordResetToken.objects.select_for_update()
            .select_related("user_account")
            .filter(
                token_hash=hash_reset_token(reset_token),
                created_at__gte=datetime.now()
                - timedelta(seconds=PWD_RESET_TOKEN_EXP_SECONDS),
            )
            .first()
        )
        if token_obj is None:
            logger.info(
                "Password reset failed: Invalid or expired token.",
            )
            return INVALID_TOKEN_RESPONSE

        has_account_auth = user is not None and not user.is_guest

        if has_account_auth and user.pk != token_obj.user_account_id:
            logger.info(
                "Password reset failed: Authenticated user %s does not match token account %s.",
                user.email,
                token_obj.user_account.email,
            )
            return INVALID_TOKEN_RESPONSE

        user = token_obj.user_account

        # Check if the new password is actually new
        if bcrypt.checkpw(new_password.encode(), user.password_hash.encode()):
            logger.info("Password reset failed: New password was not new.")
            return Response(
                {
                    "error": {
                        "new_password": [
                            "New password must be different from old password."
                        ]
                    }
                },
                status=400,
            )

        user.password_hash = bcrypt.hashpw(
            new_password.encode(), bcrypt.gensalt()
        ).decode()
        user.save()
        token_obj.delete()  # Remove the reset token after use

        if prune_sessions:
            if has_account_auth:
                # Remove all active sessions except the current one
                prune_account_sessions(request)
            else:
                # Remove all active sessions for the user
                UserSession.objects.filter(user_account=user).delete()

    return Response({"message": ["Password reset successfully."]}, status=200)


@api_endpoint("POST")
@validate_output(MessageOutputSerializer)
def logout(request):
    """
    Logs out the currently-authenticated user account by deleting the session token in the
    database and the cookie on the client.
    """
    if token := request.COOKIES.get(ACCOUNT_COOKIE_NAME):
        UserSession.objects.filter(session_token=token).delete()
    else:
        logger.info("User already logged out.")

    response = Response({"message": ["Logged out successfully."]}, status=200)
    delete_session_cookie(response, ACCOUNT_COOKIE_NAME)
    return response
