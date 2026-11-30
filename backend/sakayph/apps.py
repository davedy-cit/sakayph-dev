from django.apps import AppConfig


class SakayphConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'sakayph'
    verbose_name = 'Sakay.ph Core'

    def ready(self):
        # Import signals when app is ready
        try:
            import sakayph.signals  # noqa: F401
        except ImportError:
            pass