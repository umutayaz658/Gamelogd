from pathlib import Path
import os
import dj_database_url
from django.core.exceptions import ImproperlyConfigured

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent


# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/4.2/howto/deployment/checklist/

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = str(os.environ.get('DEBUG', '0')).lower() in ['1', 'true']

# SECURITY WARNING: keep the secret key used in production secret!
# Never boot production on the well-known insecure default — session/CSRF/token signing
# would be forgeable. Fall back to the dev default only when DEBUG is on.
SECRET_KEY = os.environ.get('SECRET_KEY')
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = 'django-insecure-default-key'
    else:
        raise ImproperlyConfigured('SECRET_KEY environment variable must be set in production.')

ALLOWED_HOSTS = os.environ.get('DJANGO_ALLOWED_HOSTS', 'localhost 127.0.0.1 [::1]').split(' ')

# Free static ngrok domain tunneling to this backend during local dev, used only for the
# Xbox OAuth redirect_uri (see XboxAuthViewSet.xbox_auth_url) — Azure won't accept a bare
# LAN IP there. Added to ALLOWED_HOSTS below so the callback request, which arrives via
# that domain, passes Django's own Host header check too.
NGROK_DOMAIN = os.environ.get('NGROK_DOMAIN', '')
if NGROK_DOMAIN:
    ALLOWED_HOSTS.append(NGROK_DOMAIN)


# Application definition

INSTALLED_APPS = [
    'daphne',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'cloudinary_storage',
    'cloudinary',
    'rest_framework',
    'rest_framework.authtoken',
    'corsheaders',
    'core',
    'api',
    'django_filters',
    'channels',
    'axes',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    # WhiteNoise doesn't declare async_capable, so under daphne/ASGI Django forced every
    # single request (not just static-file ones) through an extra sync<->async hand-off
    # to bridge this one sync-only link back to the async-capable middleware on either
    # side of it — the confirmed root cause of the 2027-01-01 production deadlocks
    # (live py-spy dumps showed worker threads blocked in WhiteNoiseMiddleware.__call__
    # -> AsyncToSync.__call__ on ordinary API requests, unrelated to WebSocket broadcasts).
    # Static files (admin assets) are now served by a plain view instead — see urls.py —
    # so that sync path is only taken on the rare request that actually hits /static/.
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # Must be last — axes needs to see the response/exception state every other
    # middleware has already produced before deciding to enforce a lockout.
    'axes.middleware.AxesMiddleware',
]

# django-axes: locks out repeated failed login attempts. Scoped to the admin site only
# (AXES_ONLY_ADMIN_SITE) so this never affects the main app's /api/login/ — that already has
# its own IP-based ScopedRateThrottle (see DEFAULT_THROTTLE_RATES['login']) and shouldn't also
# start locking out real users who mistype their password a few times.
AUTHENTICATION_BACKENDS = [
    'axes.backends.AxesStandaloneBackend',  # must be first
    'django.contrib.auth.backends.ModelBackend',
]
AXES_ONLY_ADMIN_SITE = True
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = 1  # hour
AXES_LOCKOUT_PARAMETERS = [['ip_address', 'username']]
AXES_RESET_ON_SUCCESS = True

# Never open the API to every origin: it would let any website read authenticated
# responses cross-origin. Rely on the explicit allow-list below instead.
CORS_ALLOW_ALL_ORIGINS = False

# Required so the browser sends/receives the httpOnly auth cookie cross-site during the
# transition and for same-site cookie auth after the API moves to api.gamelogd.net.
CORS_ALLOW_CREDENTIALS = True

# DJANGO_EXTRA_CORS_ORIGINS/DJANGO_EXTRA_CSRF_ORIGINS (below): same space-separated,
# env-driven convention as DJANGO_ALLOWED_HOSTS above — for testing the web app's own
# mobile view on a real phone's browser over LAN (the frontend dev server's origin
# changes with the dev machine's LAN IP, same one DJANGO_ALLOWED_HOSTS already tracks),
# not anything shipped to production.
CORS_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://gamelogd-coral.vercel.app",
    "https://gamelogd.net",
    "https://www.gamelogd.net",
] + os.environ.get('DJANGO_EXTRA_CORS_ORIGINS', '').split()

# No preview-deployment regex: a pattern like ^https://gamelogd-coral(-[a-z0-9]+)*\.vercel\.app$
# is NOT safe — the "gamelogd-coral" prefix is not reserved on Vercel, so anyone can register a
# free project named e.g. "gamelogd-coral-x" whose URL matches, and with CORS_ALLOW_CREDENTIALS
# that origin could read authenticated responses. If preview deployments need API access, add a
# regex anchored on your Vercel TEAM slug (only your team can mint those hostnames), e.g.:
#   r"^https://gamelogd-coral-[a-z0-9-]+-<your-team-slug>\.vercel\.app$"
CORS_ALLOWED_ORIGIN_REGEXES = []

CSRF_TRUSTED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://gamelogd-coral.vercel.app",
    "https://gamelogd-production.up.railway.app",
    "https://gamelogd.net",
    "https://www.gamelogd.net",
] + os.environ.get('DJANGO_EXTRA_CSRF_ORIGINS', '').split()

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
ASGI_APPLICATION = 'config.asgi.application'

REDIS_URL = os.environ.get('REDIS_URL') or os.environ.get('REDIS_PRIVATE_URL')

if REDIS_URL:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {
                "hosts": [REDIS_URL],
            },
        },
    }
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        },
    }

# Same Redis instance/REDIS_URL as the channel layer above, kept separate via KEY_PREFIX
# rather than a different logical DB index (managed Redis add-ons often restrict to DB 0).
if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
            "KEY_PREFIX": "gamelogd_cache",
            "TIMEOUT": 300,
        }
    }
else:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


# Database
# https://docs.djangoproject.com/en/4.2/ref/settings/#databases

# CI runs against a real Postgres service (see .github/workflows/ci.yml), the same engine as
# production — the old SQLite-on-CI shortcut silently no-op'ed select_for_update and skipped
# the partial unique constraints the concurrency design depends on.
DB_ENGINE = os.environ.get('DB_ENGINE', 'django.db.backends.postgresql')

DATABASES = {
    'default': {
        'ENGINE': DB_ENGINE,
        'NAME': os.path.join(BASE_DIR, 'db.sqlite3') if DB_ENGINE == 'django.db.backends.sqlite3' else os.environ.get('DB_NAME', 'gamelogd'),
        'USER': os.environ.get('DB_USER', 'postgres'),
        'PASSWORD': os.environ.get('DB_PASSWORD', 'postgres'),
        'HOST': os.environ.get('DB_HOST', 'localhost'),
        'PORT': os.environ.get('DB_PORT', '5432'),
    }
}

# Override with DATABASE_URL if provided (e.g. on Railway)
if os.environ.get('DATABASE_URL'):
    DATABASES['default'] = dj_database_url.config(default=os.environ.get('DATABASE_URL'), conn_max_age=600, ssl_require=False)
    # CONN_MAX_AGE=600 above assumes each thread reuses its own connection across many
    # requests, which holds under WSGI's thread-per-worker model but not under ASGI/Daphne
    # — a burst of concurrent requests can each land on a fresh thread, opening a
    # connection that then just sits idle for up to 10 minutes before Django reclaims it.
    # This has Postgres itself close any session idling longer than 3 minutes, independent
    # of the app, so a traffic burst can't hold far more open connections than expected
    # (needs Postgres 14+; confirmed both prod (18) and local dev (15) satisfy that).
    DATABASES['default'].setdefault('OPTIONS', {})
    DATABASES['default']['OPTIONS']['options'] = '-c idle_session_timeout=180000'


# Password validation
# https://docs.djangoproject.com/en/4.2/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/4.2/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
STATIC_URL = 'static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Storage configuration (Django 5.0+)
STORAGES = {
    "default": {
        "BACKEND": "cloudinary_storage.storage.MediaCloudinaryStorage" if os.environ.get('CLOUDINARY_URL') else "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "config.storage.NonStrictManifestStaticFilesStorage",
    },
}

# Legacy storage configurations for compatibility with older third-party packages (like django-cloudinary-storage)
STATICFILES_STORAGE = "config.storage.NonStrictManifestStaticFilesStorage"
DEFAULT_FILE_STORAGE = "cloudinary_storage.storage.MediaCloudinaryStorage" if os.environ.get('CLOUDINARY_URL') else "django.core.files.storage.FileSystemStorage"



# Cloudinary Setup
if os.environ.get('CLOUDINARY_URL'):
    CLOUDINARY_STORAGE = {
        'CLOUD_NAME': os.environ.get('CLOUDINARY_CLOUD_NAME'),
        'API_KEY': os.environ.get('CLOUDINARY_API_KEY'),
        'API_SECRET': os.environ.get('CLOUDINARY_API_SECRET'),
    }

# Default primary key field type
# https://docs.djangoproject.com/en/4.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

AUTH_USER_MODEL = 'api.User'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        # Accepts the token from the standard Authorization header OR from an httpOnly
        # cookie (CSRF-enforced). Subclasses TokenAuthentication, so header clients still work.
        'api.authentication.CookieTokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticatedOrReadOnly',
    ],
    # Rate limiting:
    #  - ScopedRateThrottle: tight per-endpoint caps on the credential/OTP endpoints (below).
    #  - AnonRateThrottle: caps unauthenticated abuse — bulk scraping of the public feed/explore/
    #    user-search surfaces (e.g. harvesting) and hammering the AllowAny endpoints.
    #  - UserRateThrottle: a generous backstop against runaway automated activity (message/follow/
    #    post spam) set high enough that normal, request-heavy SPA browsing never hits it.
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.ScopedRateThrottle',
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'login': '10/min',
        'verify_email': '10/min',
        'resend_verification': '3/min',
        'register': '5/min',
        'report': '20/hour',
        'message_send': '30/min',
        'anon': '120/min',
        'user': '600/min',
    },
}

STEAM_API_KEY = os.environ.get('STEAM_API_KEY')
GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '47915710744-n0ou1hdfknaur2ijac5gntqopbruoar1.apps.googleusercontent.com')
CRON_SECRET = os.environ.get('CRON_SECRET')
if not CRON_SECRET:
    if DEBUG:
        CRON_SECRET = 'gamelogd-local-cron-secret-key-12345'
    else:
        raise ImproperlyConfigured('CRON_SECRET environment variable must be set in production.')

# OAuth and API Keys
MICROSOFT_CLIENT_ID = os.environ.get('MICROSOFT_CLIENT_ID')
MICROSOFT_CLIENT_SECRET = os.environ.get('MICROSOFT_CLIENT_SECRET')
FRONTEND_URL = os.environ.get('FRONTEND_URL', 'http://localhost:3000')
OPENXBL_API_KEY = os.environ.get('OPENXBL_API_KEY')

# Email configuration
# In development (Docker local): print emails to console (terminal logs)
# In production: use Resend SMTP to send real emails from noreply@gamelogd.net
EMAIL_HOST_PASSWORD = (
    os.environ.get('EMAIL_HOST_PASSWORD') or 
    os.environ.get('resend_api') or 
    os.environ.get('RESEND_API_KEY')
)

if EMAIL_HOST_PASSWORD:
    # Production: Resend SMTP (or any SMTP provider)
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
    EMAIL_HOST = os.environ.get('EMAIL_HOST', 'smtp.resend.com')
    EMAIL_PORT = int(os.environ.get('EMAIL_PORT', 587))
    EMAIL_USE_TLS = True
    EMAIL_USE_SSL = False
    EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', 'resend')
    DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'Gamelogd <noreply@gamelogd.net>')
    EMAIL_TIMEOUT = 10  # Seconds - prevent SMTP hangs from killing gunicorn workers
else:
    # Development: print emails to console (docker logs backend)
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
    DEFAULT_FROM_EMAIL = 'Gamelogd <noreply@gamelogd.net>'

SUPPORT_EMAIL = os.environ.get('SUPPORT_EMAIL', 'support@gamelogd.net')

# Security Headers Settings
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_BROWSER_XSS_FILTER = True
X_FRAME_OPTIONS = 'DENY'

# Production-only transport hardening. Guarded by DEBUG so local http:// dev is unaffected.
if not DEBUG:
    # Django sits behind a TLS-terminating proxy (Railway) — trust its forwarded scheme.
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000  # 1 year
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# Cookie SameSite: 'Lax' lets first-party navigation carry cookies while blocking most
# cross-site sends. The CSRF cookie must be readable by JS so the SPA can echo it.
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_HTTPONLY = False

# When the frontend and API live on different subdomains of the same site (e.g.
# gamelogd.net + api.gamelogd.net in cookie-auth mode), set CSRF_COOKIE_DOMAIN=.gamelogd.net
# so the frontend JS can read the csrftoken cookie the API sets and echo it back as the
# X-CSRFToken header. Leave unset (host-only cookie) for header-mode / same-origin setups.
CSRF_COOKIE_DOMAIN = os.environ.get('CSRF_COOKIE_DOMAIN') or None

# Domain for the httpOnly auth cookie (see api/authentication.py set_auth_cookie).
# MUST be the shared parent domain (e.g. .gamelogd.net) when the API is on api.gamelogd.net
# but the frontend is on gamelogd.net — otherwise the cookie is host-only to the API host,
# the frontend's Next.js middleware can't see it, and every protected route bounces back to
# /login even though the session is valid. Leave unset (host-only) for same-origin setups.
AUTH_COOKIE_DOMAIN = os.environ.get('AUTH_COOKIE_DOMAIN') or None


