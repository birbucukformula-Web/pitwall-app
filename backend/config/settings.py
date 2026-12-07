import os
import sys
from pathlib import Path
from datetime import timedelta
import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

# BASE_DIR: backend klasörünü işaret eder
BASE_DIR = Path(__file__).resolve().parent.parent

# .env dosyasını yüklüyoruz
load_dotenv(os.path.join(BASE_DIR, '.env'))

INSECURE_DEFAULT_SECRET_KEY = 'django-insecure-default-key'


def resolve_secret_key(raw_key, debug, argv):
    """DEBUG=False ortamında güvenli bir SECRET_KEY zorunluluğunu denetler."""
    key = (raw_key or '').strip()
    is_test_or_collectstatic = 'test' in argv or 'collectstatic' in argv
    if key and (debug or is_test_or_collectstatic or key != INSECURE_DEFAULT_SECRET_KEY):
        return key
    if debug or is_test_or_collectstatic:
        return INSECURE_DEFAULT_SECRET_KEY
    raise ImproperlyConfigured(
        "Production ortamında (DEBUG=False) güvenli bir SECRET_KEY ortam değişkeni tanımlanmalıdır."
    )


DEBUG = os.getenv('DEBUG', 'False') == 'True'
IS_TEST = 'test' in sys.argv
SECRET_KEY = resolve_secret_key(os.getenv('SECRET_KEY'), DEBUG, sys.argv)

ALLOWED_HOSTS = os.getenv('ALLOWED_HOSTS', '').split(',') if os.getenv('ALLOWED_HOSTS') else []

# Uygulamalar
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Üçüncü Taraf Paketler
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'drf_spectacular',

    # Yerel Uygulamalar (apps dizini altındakiler)
    'apps.accounts',
    'apps.organizations',
    'apps.tasks',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware', # Statik dosyalar için (Karar #12)
    'corsheaders.middleware.CorsMiddleware',      # CORS (Karar #19)
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# Veritabanı Yapılandırması (Karar #15, #16)
if 'test' in sys.argv:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': ':memory:',
        }
    }
else:
    DATABASES = {
        'default': dj_database_url.config(
            default=os.getenv('DATABASE_URL'),
            conn_max_age=0,
            conn_health_checks=True,
        )
    }

# Özel Kullanıcı Modeli
AUTH_USER_MODEL = 'accounts.User'

# Parola Doğrulama
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# Dil ve Zaman Dilimi
LANGUAGE_CODE = 'tr-tr'
TIME_ZONE = 'Europe/Istanbul'
USE_I18N = True
USE_TZ = True

# Statik Dosyalar
STATIC_URL = 'static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework Ayarları
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'apps.accounts.authentication.PitwallJWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_THROTTLE_CLASSES': (
        'apps.accounts.throttles.PitwallAnonRateThrottle',
        'apps.accounts.throttles.PitwallUserRateThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': (
        {
            'anon': '10000/minute',
            'user': '10000/minute',
            'auth_login': '10000/minute',
            'auth_refresh': '10000/minute',
            'auth_register': '10000/minute',
            'auth_password_reset': '10000/minute',
        }
        if IS_TEST
        else {
            'anon': os.getenv('THROTTLE_ANON_RATE', '60/minute'),
            'user': os.getenv('THROTTLE_USER_RATE', '300/minute'),
            'auth_login': os.getenv('THROTTLE_AUTH_LOGIN_RATE', '10/minute'),
            'auth_refresh': os.getenv('THROTTLE_AUTH_REFRESH_RATE', '30/minute'),
            'auth_register': os.getenv('THROTTLE_AUTH_REGISTER_RATE', '5/minute'),
            'auth_password_reset': os.getenv('THROTTLE_AUTH_RESET_RATE', '5/minute'),
        }
    ),
    'NUM_PROXIES': int(os.getenv('DRF_NUM_PROXIES', '1')),
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
}

# SimpleJWT Ayarları (Karar #2: access 15 dk, refresh 7 gün)
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# CORS & CSRF Ayarları (Karar #18, #19)
CORS_ALLOWED_ORIGINS = os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if os.getenv('CORS_ALLOWED_ORIGINS') else []
CSRF_TRUSTED_ORIGINS = os.getenv('CSRF_TRUSTED_ORIGINS', '').split(',') if os.getenv('CSRF_TRUSTED_ORIGINS') else []

# Swagger / API Dokümantasyonu
SPECTACULAR_SETTINGS = {
    'TITLE': 'PitWall API',
    'DESCRIPTION': '1.5 Adana Formula Student takımı için görev yönetim panosu API dokümantasyonu',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
}

# E-posta ve Şifre Sıfırlama Ayarları
PASSWORD_RESET_TIMEOUT = int(os.getenv('PASSWORD_RESET_TIMEOUT', '1800'))
FRONTEND_URL = os.getenv('FRONTEND_URL', '').strip()

RESEND_API_KEY = os.getenv('RESEND_API_KEY', '').strip()
BREVO_API_KEY = os.getenv('BREVO_API_KEY', '').strip()

EMAIL_HOST = os.getenv('EMAIL_HOST', '').strip()
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '').strip()
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '').strip()
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True') == 'True'
EMAIL_USE_SSL = os.getenv('EMAIL_USE_SSL', 'False') == 'True'
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER or 'PitWall <noreply@pitwall.app>').strip()

if 'test' in sys.argv:
    EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
elif EMAIL_HOST:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
elif DEBUG:
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
