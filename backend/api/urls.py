from django.urls import include, path

urlpatterns = [
    path("docs/", include("api.docs.urls")),
    path("auth/", include("api.auth.urls")),
    path("event/", include("api.event.urls")),
    path("availability/", include("api.availability.urls")),
    path("dashboard/", include("api.dashboard.urls")),
    path("account/", include("api.account.urls")),
    path("guest-import/", include("api.guest_import.urls")),
]

# JSON instead of Django's HTML pages for unmatched URLs and errors outside DRF views.
# Django only uses these when DEBUG is off; in DEBUG it shows its own debug pages.
handler400 = "api.errors.bad_request_handler"
handler403 = "api.errors.permission_denied_handler"
handler404 = "api.errors.not_found_handler"
handler500 = "api.errors.server_error_handler"
