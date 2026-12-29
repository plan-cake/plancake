from django.urls import path

from . import views

urlpatterns = [
    path("register/", views.register),
    path("verify-email/", views.verify_email),
    path("login/", views.login),
    path("check-account-auth/", views.check_account_auth),
    path("start-password-reset/", views.start_password_reset),
    path("check-password-reset-code/", views.check_password_reset_code),
    path("reset-password/", views.reset_password),
    path("logout/", views.logout),
]
