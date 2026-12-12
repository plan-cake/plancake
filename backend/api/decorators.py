import functools
import logging

import requests
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import ErrorDetail, UnsupportedMediaType, ValidationError
from rest_framework.response import Response

from api.errors import InternalError, ServiceUnavailable
from api.settings import (
    CF_TURNSTILE_SECRET_KEY,
    CF_TURNSTILE_VERIFY_URL,
    GUEST_COOKIE_NAME,
)
from api.utils import (
    authenticate,
    create_guest_session,
    finalize_auth_response,
    get_client_ip_address,
    get_metadata,
)

logger = logging.getLogger("api")


def api_endpoint(method):
    """
    Defines an API endpoint that uses a single method type.

    **This must be the outer-most decorator for the view function to work properly.**
    """

    def decorator(func):
        # Exceptions aren't caught here: DRF passes them to the EXCEPTION_HANDLER
        # (`api.errors.ApiExceptionHandler`), which builds the error response.
        @functools.wraps(func)
        def wrapper(request, *args, **kwargs):
            # Currently disabled global rate limit until the auth logic is cleaned up
            # check_rate_limit(request, ThrottleScopes.GLOBAL)
            return func(request, *args, **kwargs)

        drf_view = api_view([method])(wrapper)
        metadata = get_metadata(func)
        metadata.method = method
        drf_view.metadata = metadata
        # Check if the endpoint has an output serializer
        if not metadata.output_serializer_class:
            logger.warning(
                "No output serializer defined for function: %s",
                func.__name__,
            )
        return drf_view

    return decorator


def check_auth(func):
    """
    A decorator to check if the user is authenticated based on their cookies.

    If the user is not authenticated, a guest account will NOT be created for them.

    The `user` object is made available in the `request` argument if authenticated.
    Otherwise, `request.user` will be `None`.

    If authenticated, this refreshes the session token cookie with the response.
    """

    @functools.wraps(func)
    def wrapper(request, *args, **kwargs):
        auth = authenticate(request)
        request.user = auth.session.user_account if auth.session else None
        response = func(request, *args, **kwargs)
        return finalize_auth_response(response, auth)

    return wrapper


def require_auth(func):
    """
    A decorator to check if the user is authenticated (either with an account or as a
    guest) based on their cookies.

    If the user is not authenticated, a guest account will be created for them. If the
    supplied guest account/session does not exist, a new one will be created.

    The `user` object is made available in the `request` argument after authentication.

    If authenticated, this refreshes the session token cookie with the response.
    """

    @functools.wraps(func)
    def wrapper(request, *args, **kwargs):
        auth = authenticate(request)
        if not auth.session:
            logger.info("Creating a new guest account...")
            auth.session = create_guest_session(request)
            auth.cookie_name = GUEST_COOKIE_NAME
        request.user = auth.session.user_account
        response = func(request, *args, **kwargs)
        return finalize_auth_response(response, auth)

    get_metadata(wrapper).min_auth_required = "Guest"
    return wrapper


def require_account_auth(func):
    """
    A decorator to check if the user is authenticated **strictly with an account** based
    on their cookies.

    If the user is not authenticated, an error message will be returned.

    The `user` object is made available in the `request` argument after authentication.

    If authenticated, this refreshes the session token cookie with the response.
    """

    @functools.wraps(func)
    def wrapper(request, *args, **kwargs):
        auth = authenticate(request, allow_guest=False)
        if not auth.session:
            response = Response(
                {"error": {"general": ["Account required."]}}, status=401
            )
            return finalize_auth_response(response, auth)
        request.user = auth.session.user_account
        response = func(request, *args, **kwargs)
        return finalize_auth_response(response, auth)

    get_metadata(wrapper).min_auth_required = "User Account"
    return wrapper


def raise_serializer_errors(serializer):
    """
    Raises the serializer's errors as a `ValidationError`, for the exception handler to
    format.

    Invalid choices on a top-level `ChoiceField` get a message listing the valid values,
    instead of DRF's default "is not a valid choice". The `invalid_choice` code is kept.
    """
    errors = dict(serializer.errors)
    for field_name, field_errors in errors.items():
        field = serializer.fields.get(field_name)
        if isinstance(field, serializers.ChoiceField) and any(
            getattr(err, "code", None) == "invalid_choice" for err in field_errors
        ):
            valid_values = ", ".join(str(choice) for choice in field.choices)
            errors[field_name] = [
                ErrorDetail(
                    f"Invalid value. Valid values are: {valid_values}",
                    code="invalid_choice",
                )
            ]
    raise ValidationError(errors)


def validate_json_input(serializer_class):
    """
    A decorator to validate JSON input data for a view function.

    The `serializer_class` is used to validate the request data.
    """

    def decorator(func):
        @functools.wraps(func)
        def wrapper(request, *args, **kwargs):
            if request.content_type != "application/json":
                raise UnsupportedMediaType(
                    request.content_type, detail="Request body must be JSON."
                )
            # Malformed JSON raises DRF's `ParseError` here, which the handler formats
            serializer = serializer_class(data=request.data)
            if not serializer.is_valid():
                raise_serializer_errors(serializer)
            request.validated_data = serializer.validated_data
            return func(request, *args, **kwargs)

        metadata = get_metadata(wrapper)
        metadata.input_type = "JSON Body"
        metadata.input_serializer_class = serializer_class
        return wrapper

    return decorator


def validate_query_param_input(serializer_class):
    """
    A decorator to validate query parameters for a view function.

    The `serializer_class` is used to validate the query parameters.
    """

    def decorator(func):
        @functools.wraps(func)
        def wrapper(request, *args, **kwargs):
            # Parse the query parameters into a dictionary
            # This allows for both single and multiple values for the same key
            query_dict = {}
            for key in request.query_params:
                value = request.query_params.getlist(key)
                if isinstance(value, list):
                    if len(value) == 1:
                        query_dict[key] = value[0]
                    else:
                        query_dict[key] = value
                elif isinstance(value, str):
                    query_dict[key] = value

            serializer = serializer_class(data=query_dict)
            if not serializer.is_valid():
                raise_serializer_errors(serializer)
            request.validated_data = serializer.validated_data
            return func(request, *args, **kwargs)

        metadata = get_metadata(wrapper)
        metadata.input_type = "Query Parameters"
        metadata.input_serializer_class = serializer_class
        return wrapper

    return decorator


def validate_error_format(data, input_serializer_class):
    """
    A helper function to make sure that error messages are returned in whatever crazy
    format I decided to use for this project.

    Expected format:
    ```
    {
        "error": {
            "general/[input serializer field name]": [
                "Error message",
                ...
            ],
            ...
        }
    }
    ```
    """

    def log_error_msg_error(message):
        logger.error("Error message validation error: %s", message)

    if not isinstance(data, dict):
        log_error_msg_error("Response must be a dictionary.")

    if "error" not in data or not isinstance(data["error"], dict):
        log_error_msg_error("Response must contain an 'error' dictionary.")

    if input_serializer_class:
        for field_name, value in data["error"].items():
            if field_name not in input_serializer_class().fields:
                if field_name != "general":
                    log_error_msg_error(
                        f"{field_name} must be a field name from the input serializer."
                    )
            if not isinstance(value, list):
                log_error_msg_error(f"{field_name} must be a list.")
            if not all(isinstance(item, str) for item in value):
                log_error_msg_error(f"All items in {field_name} must be strings.")
    else:
        for field_name, value in data["error"].items():
            if field_name != "general":
                log_error_msg_error(
                    f"{field_name} must be named 'general' if no input serializer is provided."
                )
            if not isinstance(value, list):
                log_error_msg_error(f"{field_name} must be a list.")


def validate_output(serializer_class):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(request, *args, **kwargs):
            response = func(request, *args, **kwargs)
            if isinstance(response, Response):
                if 200 <= response.status_code < 300:
                    serializer = serializer_class(data=response.data)
                    if serializer.is_valid():
                        response.data = serializer.validated_data
                        return response
                    else:
                        logger.error("Output validation failed: %s", serializer.errors)
                        raise InternalError()
                else:
                    validate_error_format(
                        response.data, get_metadata(wrapper).input_serializer_class
                    )
                    # If the format is bad, just print errors to the log and move on
                    # We don't want errors causing errors to cause problems in prod
                    return response
            else:
                logger.critical("Response is not a valid Response object.")
                raise InternalError()

        get_metadata(wrapper).output_serializer_class = serializer_class
        return wrapper

    return decorator


def sse_endpoint(method):
    """
    A decorator just used for documentation on endpoints that use SSE.
    """

    def decorator(func):
        metadata = get_metadata(func)
        metadata.method = method
        func.metadata = metadata
        return func

    return decorator


def require_captcha(func):
    """
    A decorator to check if the request has a valid Cloudflare Turnstile token.

    If the token is invalid, an error response will be returned.
    """

    @functools.wraps(func)
    def wrapper(request, *args, **kwargs):
        client_token = (
            request.data.get("captcha_token")
            if isinstance(request.data, dict)
            else None
        )
        if not client_token:
            return Response(
                {"error": {"general": ["CAPTCHA token is required."]}}, status=400
            )

        # Assemble payload, including client IP if possible for extra security
        payload = {
            "secret": CF_TURNSTILE_SECRET_KEY,
            "response": client_token,
        }
        if client_ip := get_client_ip_address(request):
            payload["remoteip"] = client_ip

        try:
            # Verify the token with Cloudflare Turnstile
            response = requests.post(CF_TURNSTILE_VERIFY_URL, data=payload, timeout=5)
            response.raise_for_status()
            result = response.json()
            if not result.get("success"):
                return Response(
                    {"error": {"general": ["CAPTCHA verification failed."]}}, status=400
                )
        except Exception as e:
            logger.warning("CAPTCHA verification had a problem: %s", e)
            raise ServiceUnavailable(
                "CAPTCHA verification is unavailable, try again later."
            ) from e

        return func(request, *args, **kwargs)

    get_metadata(wrapper).captcha_required = True
    return wrapper
