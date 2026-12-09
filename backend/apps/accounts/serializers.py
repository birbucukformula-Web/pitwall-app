import re
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from .authentication import TOKEN_VERSION_CLAIM
from .models import User, Notification
from apps.organizations.models import Organization, Unit

ALLOWED_AVATAR_PRESETS = {
    'red', 'blue', 'black', 'frog', 'pink', 'purple', 'yellow', 'orange', 'white'
}
AVATAR_DATA_URL_RE = re.compile(r'^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$')
MAX_AVATAR_LENGTH = 400_000

class NotificationSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    task_id = serializers.IntegerField(source='task.id', read_only=True)
    task_title = serializers.CharField(source='task.title', read_only=True)
    isRead = serializers.BooleanField(source='is_read', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    taskId = serializers.IntegerField(source='task.id', read_only=True)

    class Meta:
        model = Notification
        fields = (
            'id', 'type', 'title', 'message', 'link',
            'is_read', 'created_at', 'task_id', 'task_title',
            'actor_name', 'isRead', 'createdAt', 'taskId'
        )
        read_only_fields = ('id', 'created_at', 'type', 'title', 'message', 'link', 'task_id', 'task_title')

    def get_actor_name(self, obj):
        if obj.actor:
            name = obj.actor.get_full_name()
            return name if name else obj.actor.username
        return None


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ('id', 'name', 'slug', 'season', 'race_date')

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    username_field = User.USERNAME_FIELD

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token[TOKEN_VERSION_CLAIM] = user.token_version
        return token

    def validate(self, attrs):
        username_input = attrs.get(self.username_field)
        if username_input:
            cleaned = username_input.strip()
            user = User.objects.filter(email__iexact=cleaned).first()
            if user:
                attrs[self.username_field] = user.username
        return super().validate(attrs)


class CustomTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        refresh = self.token_class(attrs["refresh"])
        user_id = refresh.payload.get(jwt_settings.USER_ID_CLAIM)
        user = None
        if user_id is not None:
            user = User.objects.filter(**{jwt_settings.USER_ID_FIELD: user_id}).first()

        if user is None or not jwt_settings.USER_AUTHENTICATION_RULE(user):
            raise AuthenticationFailed(
                self.error_messages["no_active_account"],
                "no_active_account",
            )

        if refresh.payload.get(TOKEN_VERSION_CLAIM) != user.token_version:
            raise AuthenticationFailed(
                "Oturumunuz geçersiz kılınmış. Lütfen yeniden giriş yapın.",
                "token_revoked",
            )

        return super().validate(attrs)

class UserSerializer(serializers.ModelSerializer):
    organization = OrganizationSerializer(read_only=True)
    unit_id = serializers.IntegerField(source='unit.id', read_only=True)
    unit_name = serializers.CharField(source='unit.name', read_only=True)
    accessible_unit_ids = serializers.SerializerMethodField()
    writable_unit_ids = serializers.SerializerMethodField()
    can_comment_all_units = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'first_name', 'last_name',
            'role', 'is_active', 'date_joined', 'organization',
            'unit_id', 'unit_name', 'avatar',
            'accessible_unit_ids', 'writable_unit_ids', 'can_comment_all_units',
        )

    def get_accessible_unit_ids(self, obj):
        from apps.accounts.permissions import get_visible_unit_ids
        return get_visible_unit_ids(obj)

    def get_writable_unit_ids(self, obj):
        from apps.accounts.permissions import get_write_unit_ids
        return get_write_unit_ids(obj)

    def get_can_comment_all_units(self, obj):
        return obj.role in (User.Role.CAPTAIN, User.Role.DEPARTMENT_LEAD)


class UserMeUpdateSerializer(serializers.ModelSerializer):
    avatar = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    first_name = serializers.CharField(required=False, allow_blank=False, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=False, max_length=150)

    class Meta:
        model = User
        fields = ('first_name', 'last_name', 'avatar')

    def validate_first_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Ad alanı boş bırakılamaz.")
        return cleaned

    def validate_last_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Soyad alanı boş bırakılamaz.")
        return cleaned

    def validate_avatar(self, value):
        if not value:
            return ''
        val = value.strip()
        if not val:
            return ''
        if val in ALLOWED_AVATAR_PRESETS:
            return val
        if len(val) > MAX_AVATAR_LENGTH:
            raise serializers.ValidationError("Profil fotoğrafı boyutu çok büyük.")
        if AVATAR_DATA_URL_RE.match(val):
            return val
        raise serializers.ValidationError("Geçersiz profil fotoğrafı formatı.")

class MemberAdminUpdateSerializer(serializers.ModelSerializer):
    unit_id = serializers.PrimaryKeyRelatedField(
        queryset=Unit.objects.all(),
        source='unit',
        required=False,
        allow_null=True
    )

    class Meta:
        model = User
        fields = ('id', 'role', 'unit_id', 'is_active', 'first_name', 'last_name')

    def validate_unit_id(self, value):
        request = self.context.get('request')
        if value and request and getattr(request.user, 'organization_id', None):
            if value.organization_id != request.user.organization_id:
                raise serializers.ValidationError("Seçilen birim kendi organizasyonunuza ait olmalıdır.")
        return value


class CaptainTransferSerializer(serializers.Serializer):
    new_captain_id = serializers.IntegerField()
    demote_role = serializers.ChoiceField(
        choices=(User.Role.DEPARTMENT_LEAD, User.Role.LEAD, User.Role.MEMBER),
        default=User.Role.LEAD
    )

class UserRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=True)
    last_name = serializers.CharField(required=True)

    class Meta:
        model = User
        fields = ('email', 'first_name', 'last_name', 'password')

    def validate_email(self, value):
        normalized = value.strip().lower()
        if (
            User.objects.filter(email__iexact=normalized).exists()
            or User.objects.filter(username__iexact=normalized).exists()
        ):
            raise serializers.ValidationError("Bu e-posta adresi zaten kullanımda.")
        return normalized

    def validate_first_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Ad alanı boş bırakılamaz.")
        return cleaned

    def validate_last_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Soyad alanı boş bırakılamaz.")
        return cleaned

    def validate(self, attrs):
        candidate = User(
            username=attrs['email'],
            email=attrs['email'],
            first_name=attrs['first_name'],
            last_name=attrs['last_name'],
        )
        _validate_new_password(attrs['password'], candidate)
        return attrs

    def create(self, validated_data):
        username = validated_data['email']
        user = User.objects.create(
            username=username,
            email=validated_data['email'],
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            is_active=False  # Must be approved by captain
        )
        user.set_password(validated_data['password'])
        user.save()
        return user


def _resolve_reset_user(uid, token):
    """Base64 UID ve tek kullanımlık token'ı doğrular, aktif kullanıcıyı döner."""
    try:
        user_pk = force_str(urlsafe_base64_decode(uid))
        user = User.objects.filter(pk=user_pk, is_active=True).first()
    except (TypeError, ValueError, OverflowError):
        user = None

    if user is None or not default_token_generator.check_token(user, token):
        raise serializers.ValidationError("Bu şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.")
    return user


def _validate_new_password(password, user):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(
        error_messages={'invalid': 'Geçerli bir e-posta adresi girin.'}
    )

    def validate_email(self, value):
        return value.strip()


class PasswordResetValidateSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()

    def validate(self, attrs):
        attrs['user'] = _resolve_reset_user(attrs['uid'], attrs['token'])
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = _resolve_reset_user(attrs['uid'], attrs['token'])
        _validate_new_password(attrs['new_password'], user)
        attrs['user'] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError("Mevcut şifreniz hatalı.")
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        if attrs['current_password'] == attrs['new_password']:
            raise serializers.ValidationError({"new_password": "Yeni şifreniz mevcut şifrenizle aynı olamaz."})
        _validate_new_password(attrs['new_password'], user)
        return attrs
