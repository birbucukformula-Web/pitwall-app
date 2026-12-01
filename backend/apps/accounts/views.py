from rest_framework import generics, permissions, exceptions, views, status
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model
from django.db.models import Q
from .models import Notification
from .serializers import (
    CustomTokenObtainPairSerializer,
    UserSerializer,
    UserMeUpdateSerializer,
    UserRegistrationSerializer,
    MemberAdminUpdateSerializer,
    NotificationSerializer,
)
from .permissions import IsAuthenticatedOrgMember, IsCaptain, filter_accessible_notifications

User = get_user_model()

# /auth/login/ endpoint'i
class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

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

    def perform_update(self, serializer):
        user = serializer.instance
        if not user.organization:
            serializer.save(organization=self.request.user.organization)
        else:
            serializer.save()

    def perform_destroy(self, instance):
        if instance.id == self.request.user.id:
            raise exceptions.ValidationError("Kaptan kendi hesabını pasife alamaz.")
        if instance.organization is None and not instance.is_active:
            instance.delete()
        else:
            instance.is_active = False
            instance.save()

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = UserRegistrationSerializer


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


class NotificationReadView(generics.UpdateAPIView):
    """
    Tekil bir bildirimi okundu (veya okunmadı) olarak günceller.
    PATCH /api/v1/notifications/<id>/read/
    """
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return filter_accessible_notifications(
            user,
            Notification.objects.filter(recipient=user)
        )

    def patch(self, request, *args, **kwargs):
        instance = self.get_object()
        # Eğer istek gövdesinde is_read belirtilmişse onu kullan, yoksa True yap
        is_read = request.data.get('is_read', True)
        instance.is_read = bool(is_read)
        instance.save(update_fields=['is_read'])
        serializer = self.get_serializer(instance)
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

