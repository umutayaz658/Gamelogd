"""
URL configuration for config_tmp project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
import re

from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve as serve_static

urlpatterns = [
    # Deliberately not at the predictable '/admin/' path — cuts down the constant bot/scanner
    # traffic every internet-facing Django admin gets at that URL. Not a real security boundary
    # by itself (that's what the auth + django-axes lockout below is for), just noise reduction.
    path('panel-590a093927f4/', admin.site.urls),
    path('api/', include('api.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    # Static files (admin CSS/JS) used to be served by WhiteNoiseMiddleware, but that
    # middleware isn't async_capable — see the comment on MIDDLEWARE in settings.py for
    # why that caused full production deadlocks. django.views.static.serve is a plain
    # view, so only a request that actually hits /static/ pays the sync hand-off cost,
    # not every request site-wide. Traffic here is low (this is a headless API backend;
    # the only consumer is the admin panel), so its production caveats don't apply.
    urlpatterns += [
        re_path(r'^%s(?P<path>.*)$' % re.escape(settings.STATIC_URL.lstrip('/')),
                serve_static, {'document_root': settings.STATIC_ROOT}),
    ]
