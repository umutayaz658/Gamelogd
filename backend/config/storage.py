from django.contrib.staticfiles.storage import ManifestStaticFilesStorage


class NonStrictManifestStaticFilesStorage(ManifestStaticFilesStorage):
    """Same as Django's default, but doesn't fail collectstatic when a file referenced in
    a CSS/JS asset (source maps, missing svgs, etc.) can't be found — matches the
    WHITENOISE_MANIFEST_STRICT = False behavior this replaces."""
    manifest_strict = False
