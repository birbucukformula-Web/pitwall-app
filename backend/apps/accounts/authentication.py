from django.utils.translation import gettext_lazy as _
from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed

TOKEN_VERSION_CLAIM = 'token_version'


class PitwallJWTAuthentication(JWTAuthentication):
    """Access token üzerindeki oturum sürümünü (token_version) veritabanıyla doğrular."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        token_version = validated_token.get(TOKEN_VERSION_CLAIM)
        if token_version != user.token_version:
            raise AuthenticationFailed(
                _("Oturumunuz geçersiz kılınmış. Lütfen yeniden giriş yapın."),
                code="token_revoked",
            )
        return user


class PitwallJWTScheme(SimpleJWTScheme):
    """drf-spectacular Swagger UI üzerinde Bearer JWT doğrulama tanımı."""
    target_class = 'apps.accounts.authentication.PitwallJWTAuthentication'
    name = 'jwtAuth'
