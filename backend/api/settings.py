import logging
import os
import time
import traceback
from pathlib import Path
from urllib.parse import urlparse

import environ
import requests
from celery.schedules import crontab
from django.core.mail import send_mail

from api.logging import FancyFormatter

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

environ.Env.read_env(BASE_DIR / ".env")
env = environ.Env()

# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/

SECRET_KEY = env("SECRET_KEY")

DEBUG = env.bool("DEBUG", default=False)
TEST_ENVIRONMENT = env("TEST_ENVIRONMENT", default="")
if DEBUG and (TEST_ENVIRONMENT not in ["Local", "Codespaces"]):
    raise ValueError(
        "DEBUG is True but TEST_ENVIRONMENT is not set to Local or Codespaces."
    )

BASE_URL = env("BASE_URL")
API_URL = env("API_URL")
COOKIE_DOMAIN = None if DEBUG else env("COOKIE_DOMAIN")

# Application definition

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "drf_standardized_errors",
    "api",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "corsheaders.middleware.CorsMiddleware",
]

# CORS, CSRF, and allowed hosts settings
CORS_ALLOW_ALL_ORIGINS = True if DEBUG else False
CORS_ALLOWED_ORIGINS = [BASE_URL, "http://localhost"]
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = [BASE_URL, "http://localhost"]
CSRF_COOKIE_DOMAIN = COOKIE_DOMAIN
ALLOWED_HOSTS = ["*"] if DEBUG else [urlparse(API_URL).hostname, "localhost"]

ROOT_URLCONF = "api.urls"

WSGI_APPLICATION = "api.wsgi.application"


# Database
# https://docs.djangoproject.com/en/5.2/ref/settings/#databases

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("DB_NAME"),
        "USER": env("DB_USER"),
        "PASSWORD": env("DB_PASSWORD"),
        "HOST": env("DB_HOST"),
        "PORT": env("DB_PORT"),
        # Under ASGI each request runs in its own thread, so Django's per-thread
        # persistent connections (CONN_MAX_AGE > 0) never get reused. Instead, each
        # worker process keeps a shared psycopg pool, which requires CONN_MAX_AGE = 0.
        "CONN_MAX_AGE": 0,
        "OPTIONS": {
            "pool": {
                # The sizes are defined in environment variables with defaults to allow
                # some processes (like Celery) to have different values.
                "min_size": env.int("DB_POOL_MIN_SIZE", default=1),
                "max_size": env.int("DB_POOL_MAX_SIZE", default=4),
                "timeout": 10,  # Seconds to wait for a free connection
                "max_idle": 300,  # Close extra connections idle for 5 minutes
            },
        },
    }
}

# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_TZ = False


# Throttle scope classes for consistent rate limit handling
class ThrottleScope:
    def __init__(self, key, limited_action):
        self.key = key
        self.message = limited_action + " limit reached ({rate}). Try again later."


# Defining all scopes as object constants
class ThrottleScopes:
    GLOBAL = ThrottleScope("global", "Rate")
    USER_ACCOUNT_CREATION = ThrottleScope(
        "user_account_creation", "User account creation"
    )
    GUEST_ACCOUNT_CREATION = ThrottleScope(
        "guest_account_creation", "Guest account creation"
    )
    LOGIN = ThrottleScope("login", "Login")
    PASSWORD_RESET = ThrottleScope("password_reset", "Password reset")
    EVENT_CREATION = ThrottleScope("event_creation", "Event creation")
    AVAILABILITY_ADD = ThrottleScope("availability_add", "Availability submission")
    CODE_CHECK = ThrottleScope("code_check", "Verification code checking")


REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "EXCEPTION_HANDLER": "drf_standardized_errors.handler.exception_handler",
    "DEFAULT_THROTTLE_RATES": {
        ThrottleScopes.GLOBAL.key: "300/min",
        ThrottleScopes.USER_ACCOUNT_CREATION.key: "100/min",
        ThrottleScopes.GUEST_ACCOUNT_CREATION.key: "100/min",
        ThrottleScopes.LOGIN.key: "30/hour",
        ThrottleScopes.PASSWORD_RESET.key: "10/hour",
        ThrottleScopes.EVENT_CREATION.key: "25/hour",
        ThrottleScopes.AVAILABILITY_ADD.key: "50/hour",
        ThrottleScopes.CODE_CHECK.key: "10/min",
    },
}

# Formats every error response; see api/errors.py
DRF_STANDARDIZED_ERRORS = {
    "EXCEPTION_HANDLER_CLASS": "api.errors.ApiExceptionHandler",
    # Return JSON errors for crashes even in DEBUG, instead of Django's debug page
    "ENABLE_IN_DEBUG_FOR_UNHANDLED_EXCEPTIONS": True,
}

# Cloudflare Turnstile secret key
CF_TURNSTILE_SECRET_KEY = env("CF_TURNSTILE_SECRET_KEY")
CF_TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

SESS_EXP_SECONDS = 3600  # 1 hour

LONG_SESS_EXP_SECONDS = 31536000  # 1 year

EMAIL_CODE_EXP_SECONDS = 600  # 10 minutes
PWD_RESET_CODE_EXP_SECONDS = 600  # 10 minutes
PWD_RESET_TOKEN_EXP_SECONDS = 600  # 10 minutes
MAX_VERIFICATION_CODE_ATTEMPTS = 10

URL_CODE_EXP_SECONDS = 1209600  # 14 days

# Touch intervals, which are the minimum time between writes of the last used time. This
# could result in these objects expiring slightly earlier than intended, but it avoids a
# database write on every request.
SESS_TOUCH_INTERVAL_SECONDS = 60
URL_CODE_TOUCH_INTERVAL_SECONDS = 3600

ACCOUNT_COOKIE_NAME = "account_sess_token"
GUEST_COOKIE_NAME = "guest_sess_token"


# Email settings
SEND_EMAILS = env.bool("SEND_EMAILS", default=False)
if not SEND_EMAILS:
    # Nothing should try to send, but if it does, print it to the console
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
elif DEBUG:
    # For use with something like Mailpit
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST = env("SMTP_HOST")
    EMAIL_PORT = env.int("SMTP_PORT")
    EMAIL_USE_TLS = False
    EMAIL_HOST_USER = env("SMTP_HOST_USER")
    EMAIL_HOST_PASSWORD = env("SMTP_HOST_PASSWORD")
else:
    # For production, uses AWS SES
    EMAIL_BACKEND = "django_ses.SESBackend"
    AWS_SES_ACCESS_KEY_ID = env("AWS_SES_ACCESS_KEY_ID")
    AWS_SES_SECRET_ACCESS_KEY = env("AWS_SES_SECRET_ACCESS_KEY")
    AWS_SES_REGION_NAME = env("AWS_SES_REGION_NAME")
    AWS_SES_REGION_ENDPOINT = env("AWS_SES_REGION_ENDPOINT")
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL")
EMAIL_BRIDGE_SECRET = env("EMAIL_BRIDGE_SECRET")
EMAIL_TIMEOUT = 10  # seconds

# Discord Webhook URL
# Errors will only be sent if this is set.
DISCORD_WEBHOOK_URL = env("DISCORD_WEBHOOK_URL", default=None)

# Automated tasks
CELERY_BEAT_SCHEDULE = {
    "daily_duties": {
        "task": "api.tasks.daily_duties",
        "schedule": crontab(hour=0, minute=0),  # Every day at midnight
    },
}
CELERY_BROKER_URL = "redis://localhost:6379/0"

# Live updates
LIVE_UPDATES_URL = "redis://localhost:6379/1"
LIVE_UPDATES_HEARTBEAT_SECONDS = 1
MAX_LIVE_CONNECTIONS_EVENT = 25
MAX_LIVE_CONNECTIONS_GLOBAL = 500
# For publishing updates, which is a fast and one-time operation
REDIS_SYNC_POOL_SIZE = 20
# For subscribing to updates, which holds a connection open
# It's slightly higher than the max global connections to prevent hanging
REDIS_ASYNC_POOL_SIZE = 510

LOG_DIR = env("LOG_DIR")
os.makedirs(LOG_DIR, exist_ok=True)  # Make the log directory if it doesn't exist
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{levelname:<8} {asctime}] {module:<12} {funcName:<25} {message}",
            "style": "{",
        },
        "simple": {
            "()": FancyFormatter,
            "format": "[{levelname:<8} {asctime}] {message}",
            "datefmt": "%H:%M:%S",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "simple",
            "level": "DEBUG" if DEBUG else "WARNING",
        },
        "file": {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": f"{LOG_DIR}/django.log",
            "formatter": "verbose",
            "level": "DEBUG" if DEBUG else "INFO",
            "maxBytes": 1024 * 1024 * 5,  # 5 MB
            "backupCount": 5,
        },
    },
    "loggers": {
        "django": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": True,
        },
        "api": {
            "handlers": ["console", "file"],
            "level": "DEBUG",
            "propagate": False,
        },
        "uvicorn": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
    },
}


# Custom logger just to add some of my own custom logging functions
# We love DRY!!!
class PlancakeLogger(logging.Logger):
    def execute_webhook(self, msg, color):
        if DISCORD_WEBHOOK_URL:
            try:
                requests.post(
                    DISCORD_WEBHOOK_URL,
                    json={
                        "embeds": [
                            {
                                "title": "Error",
                                "description": msg,
                                "color": color,
                                "timestamp": time.strftime(
                                    "%Y-%m-%dT%H:%M:%SZ", time.gmtime()
                                ),
                            }
                        ]
                    },
                    timeout=5,
                )
            except Exception as e:
                self.warning(
                    "Failed to execute Discord Webhook for error logging: %s\nIf you don't have Webhooks set up, leave the environment variable empty.",
                    e,
                )

    def db_error(self, msg, *args, **kwargs):
        self.error("Database error: %s", msg, *args, **kwargs)

    def error(self, msg, *args, **kwargs):
        super().error(msg, *args, **kwargs)
        formatted_msg = str(msg) % args if args else str(msg)
        self.execute_webhook(formatted_msg, 0xFF0000)

    def critical(self, msg, *args, **kwargs):
        super().critical(msg, *args, **kwargs)
        formatted_msg = str(msg) % args if args else str(msg)
        self.execute_webhook(formatted_msg, 0xFF00FF)


# Now any logger in the project will have access to this class
logging.setLoggerClass(PlancakeLogger)

MAX_URL_CODE_LENGTH = 32
URL_CODE_FORMAT_REGEX = r"[A-Za-z0-9\-]+"

RAND_URL_CODE_LENGTH = 8
RAND_URL_CODE_ATTEMPTS = 4

MAX_DATE_TIME_EVENT_DAYS = 64
MAX_CALENDAR_EVENT_DAYS = 128
