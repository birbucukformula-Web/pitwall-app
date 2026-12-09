from rest_framework import generics, permissions, exceptions, views, status
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.db.models import Q
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from .emails import (
    is_email_delivery_configured,
    resolve_frontend_base_url,
    send_password_reset_email,
)
from .models import Notification
from .serializers import (
    CustomTokenObtainPairSerializer,
    CustomTokenRefreshSerializer,
    UserSerializer,
    UserMeUpdateSerializer,
    UserRegistrationSerializer,
    MemberAdminUpdateSerializer,
    CaptainTransferSerializer,
    PasswordResetRequestSerializer,
    PasswordResetValidateSerializer,
    PasswordResetConfirmSerializer,
    ChangePasswordSerializer,
    NotificationSerializer,
)
from .permissions import IsAuthenticatedOrgMember, IsCaptain, filter_accessible_notifications
from .throttles import PitwallScopedRateThrottle

User = get_user_model()

# /auth/login/ endpoint'i
class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_login'


# /auth/refresh/ endpoint'i
class CustomTokenRefreshView(TokenRefreshView):
    serializer_class = CustomTokenRefreshSerializer
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_refresh'

# /auth/me/ endpoint'i (O an giriş yapmış kullanıcının kendi bilgilerini döner/günceller)
class UserMeView(generics.RetrieveUpdateAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method in ('PATCH', 'PUT'):
            return UserMeUpdateSerializer
        return UserSerializer

    def get_object(self):
        return self.request.user

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(instance).data)

# /members/ endpoint'i (Kullanıcı ile aynı organizasyondaki kullanıcıları listeler)
class MemberListView(generics.ListAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticatedOrgMember]

    def get_queryset(self):
        user = self.request.user
        if not hasattr(user, 'organization') or not user.organization:
            return User.objects.none()

        status_param = self.request.query_params.get('status')
        qs = User.objects.filter(organization=user.organization)

        # Captain ise onay bekleyenleri veya tümünü filtreleyebilir
        if status_param == 'pending' and user.role == 'captain':
            return User.objects.filter(organization__isnull=True, is_active=False).order_by('-date_joined')
        elif status_param == 'all' and user.role == 'captain':
            return qs.order_by('first_name', 'username')

        # Varsayılan: sadece onaylı/aktif üyeler
        return qs.filter(is_active=True).order_by('first_name', 'username')

def _ensure_other_active_captain_exists(organization, exclude_user_id):
    """Organizasyonda en az bir aktif kaptan kalmasını garanti eder."""
    if not organization:
        return
    has_other = User.objects.filter(
        organization=organization,
        role=User.Role.CAPTAIN,
        is_active=True
    ).exclude(pk=exclude_user_id).exists()
    if not has_other:
        raise exceptions.ValidationError(
            "Organizasyonda en az bir aktif kaptan kalmalıdır. Önce başka bir üyeye kaptan yetkisi verin veya kaptanlığı devredin."
        )


# /members/<id>/ endpoint'i (Captain rol, birim güncelleyebilir veya üyeyi pasife alabilir)
class MemberDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = MemberAdminUpdateSerializer
    permission_classes = [IsAuthenticatedOrgMember, IsCaptain]

    def get_queryset(self):
        user = self.request.user
        if hasattr(user, 'organization') and user.organization:
            if user.role == 'captain':
                return User.objects.filter(
                    Q(organization=user.organization) |
                    Q(organization__isnull=True, is_active=False)
                )
            return User.objects.filter(organization=user.organization)
        return User.objects.none()

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(UserSerializer(serializer.instance).data)

    def perform_update(self, serializer):
        user = serializer.instance
        old_role = user.role
        old_is_active = user.is_active
        new_role = serializer.validated_data.get('role', user.role)
        new_is_active = serializer.validated_data.get('is_active', user.is_active)

        if user.role == User.Role.CAPTAIN and user.is_active:
            if new_role != User.Role.CAPTAIN or not new_is_active:
                _ensure_other_active_captain_exists(self.request.user.organization, user.pk)

        if not user.organization:
            saved_user = serializer.save(organization=self.request.user.organization)
        else:
            saved_user = serializer.save()

        if (old_is_active and not saved_user.is_active) or (old_is_active and old_role != saved_user.role):
            saved_user.bump_token_version()

    def perform_destroy(self, instance):
        if instance.id == self.request.user.id:
            raise exceptions.ValidationError("Kaptan kendi hesabını pasife alamaz.")
        if instance.role == User.Role.CAPTAIN and instance.is_active:
            _ensure_other_active_captain_exists(self.request.user.organization, instance.pk)
        if instance.organization is None and not instance.is_active:
            instance.delete()
        else:
            instance.is_active = False
            instance.save(update_fields=['is_active'])
            instance.bump_token_version()


class CaptainTransferView(views.APIView):
    """
    Mevcut kaptanın kaptanlık yetkisini aynı organizasyondaki aktif bir üyeye devretmesini sağlar.
    POST /api/v1/members/transfer-captain/
    """
    permission_classes = [IsAuthenticatedOrgMember, IsCaptain]

    def post(self, request):
        serializer = CaptainTransferSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_captain_id = serializer.validated_data['new_captain_id']
        demote_role = serializer.validated_data['demote_role']

        if new_captain_id == request.user.pk:
            raise exceptions.ValidationError("Kaptanlığı kendinize devredemezsiniz.")

        new_captain = User.objects.filter(
            pk=new_captain_id,
            organization=request.user.organization,
            is_active=True
        ).first()
        if not new_captain:
            raise exceptions.ValidationError("Seçilen kullanıcı organizasyonunuzda aktif bir üye değil.")

        with transaction.atomic():
            new_captain.role = User.Role.CAPTAIN
            new_captain.save(update_fields=['role'])
            request.user.role = demote_role
            request.user.save(update_fields=['role'])

        return Response({
            "status": "success",
            "previous_captain": UserSerializer(request.user).data,
            "new_captain": UserSerializer(new_captain).data,
        }, status=status.HTTP_200_OK)

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = UserRegistrationSerializer
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_register'


class PasswordResetRequestView(views.APIView):
    """
    E-posta adresi ile tek kullanımlık şifre sıfırlama bağlantısı gönderir.
    POST /api/v1/auth/password-reset/
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if not is_email_delivery_configured():
            return Response(
                {"detail": "E-posta gönderim servisi henüz yapılandırılmamış. Lütfen takım yöneticinizle iletişime geçin."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        email = serializer.validated_data['email']
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            frontend_url = resolve_frontend_base_url(request)
            reset_url = f"{frontend_url}/reset-password?uid={uid}&token={token}"
            try:
                send_password_reset_email(user, reset_url)
            except Exception as exc:
                import logging
                logging.getLogger(__name__).exception("Password reset email failed: %s", exc)
                return Response(
                    {"detail": "E-posta gönderilirken bir sorun oluştu. Lütfen daha sonra tekrar deneyin."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        return Response(
            {"detail": "Eğer bu e-posta adresine kayıtlı aktif bir hesabınız varsa şifre sıfırlama bağlantısı gönderildi."},
            status=status.HTTP_200_OK,
        )


class PasswordResetValidateView(views.APIView):
    """
    Sıfırlama bağlantısındaki uid/token ikilisinin geçerli olup olmadığını kontrol eder.
    POST /api/v1/auth/password-reset/validate/
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_password_reset'

    def post(self, request):
        serializer = PasswordResetValidateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({"valid": True}, status=status.HTTP_200_OK)


class PasswordResetConfirmView(views.APIView):
    """
    Geçerli uid/token ile kullanıcının yeni şifresini kaydeder.
    POST /api/v1/auth/password-reset/confirm/
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PitwallScopedRateThrottle]
    throttle_scope = 'auth_password_reset'

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        user.bump_token_version()
        return Response(
            {"detail": "Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz."},
            status=status.HTTP_200_OK,
        )


class ChangePasswordView(views.APIView):
    """
    Oturum açmış kullanıcının mevcut şifresini doğrulayarak şifresini değiştirmesini sağlar.
    POST /api/v1/auth/change-password/
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        request.user.bump_token_version()
        fresh_refresh = CustomTokenObtainPairSerializer.get_token(request.user)
        return Response(
            {
                "detail": "Şifreniz başarıyla değiştirildi.",
                "access": str(fresh_refresh.access_token),
                "refresh": str(fresh_refresh),
            },
            status=status.HTTP_200_OK,
        )


# ==========================================
# BİLDİRİM (NOTIFICATION) VIEW'LARI
# ==========================================

class NotificationListView(generics.ListAPIView):
    """
    Giriş yapmış kullanıcının bildirimlerini listeler.
    ?status=unread parametresi ile sadece okunmamışlar filtrelenebilir.
    """
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = filter_accessible_notifications(
            user,
            Notification.objects.filter(recipient=user).select_related('actor', 'task')
        )
        status_param = self.request.query_params.get('status')
        if status_param == 'unread':
            qs = qs.filter(is_read=False)
        return qs.order_by('-created_at')[:100]


class NotificationReadView(generics.RetrieveUpdateAPIView):
    """
    Tekil bir bildirimi okur (GET) veya okundu/okunmadı olarak günceller (PUT/PATCH).
    GET/PUT/PATCH /api/v1/notifications/<id>/ ve /api/v1/notifications/<id>/read/
    """
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return filter_accessible_notifications(
            user,
            Notification.objects.filter(recipient=user).select_related('actor', 'task')
        )

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        is_read = request.data.get('is_read', True)
        serializer = self.get_serializer(
            instance,
            data={'is_read': is_read},
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class NotificationMarkAllReadView(views.APIView):
    """
    Giriş yapmış kullanıcının tüm okunmamış bildirimlerini okundu yapar.
    POST /api/v1/notifications/mark-all-read/
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        updated_count = filter_accessible_notifications(
            request.user,
            Notification.objects.filter(recipient=request.user, is_read=False)
        ).update(is_read=True)
        return Response({
            "status": "success",
            "marked_count": updated_count
        }, status=status.HTTP_200_OK)


class NotificationUnreadCountView(views.APIView):
    """
    Giriş yapmış kullanıcının okunmamış bildirim sayısını döner.
    GET /api/v1/notifications/unread-count/
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        count = filter_accessible_notifications(
            request.user,
            Notification.objects.filter(recipient=request.user, is_read=False)
        ).count()
        return Response({"unread_count": count}, status=status.HTTP_200_OK)

