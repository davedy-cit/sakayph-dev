"""
PAGASA Weather Service and Auto-Surge Trigger Service for Sakay.ph.

Integrates with PAGASA (Philippine Atmospheric, Geophysical and Astronomical Services
Administration) weather API to fetch weather alerts and automatically trigger
surge pricing (Bagyo Mode) based on weather conditions.

Follows SOLID principles:
- Single Responsibility: Each service has one clear purpose
- Open/Closed: Can be extended without modification
- Dependency Inversion: Depends on Django settings, not concrete HTTP clients
"""

import logging
from decimal import Decimal
from django.utils import timezone
from django.conf import settings
from datetime import timedelta

from analytics.models import WeatherAlert, AutoSurgeTrigger, SurgePeriod, SurgeNotification

logger = logging.getLogger('analytics')


class PAGASAWeatherService:
    """
    Service for fetching weather alerts from PAGASA API.

    Single Responsibility: Only handles communication with PAGASA weather API.
    Open/Closed: Can be extended to support different API versions or providers.
    """

    def __init__(self):
        self.api_key = getattr(settings, 'PAGASA_API_KEY', '')
        self.base_url = getattr(settings, 'PAGASA_API_BASE_URL', 'https://pagasa.dost.gov.ph/api')
        self.fetch_interval_minutes = getattr(settings, 'PAGASA_FETCH_INTERVAL_MINUTES', 15)

    def fetch_weather_alerts(self):
        """
        Fetch active weather alerts from PAGASA API.

        Returns a list of alert dictionaries with normalized fields.
        In development without a PAGASA API key, returns an empty list
        and logs a warning so the system degrades gracefully.
        """
        if not self.api_key:
            logger.warning(
                'PAGASA_API_KEY not configured. Skipping weather alert fetch. '
                'Set PAGASA_API_KEY in .env to enable PAGASA integration.'
            )
            return []

        try:
            import requests
            headers = {'Authorization': f'Bearer {self.api_key}'} if self.api_key else {}
            response = requests.get(
                f'{self.base_url}/alerts/',
                headers=headers,
                timeout=10,
            )
            response.raise_for_status()
            data = response.json()
            return data.get('alerts', data if isinstance(data, list) else [])
        except ImportError:
            logger.error('requests library not installed. Cannot fetch PAGASA alerts.')
            return []
        except Exception as exc:
            logger.error(f'Error fetching PAGASA weather alerts: {exc}')
            return []

    def normalize_alert(self, raw_alert):
        """
        Normalize a raw PAGASA API alert into a common dictionary format.

        Expected raw fields (varies by PAGASA API version):
        - alert_id: Unique alert identifier
        - alert_type: typhoon, heavy_rain, flood, storm_surge, thunderstorm, general
        - severity: info, watch, warning, critical
        - title: Alert title
        - description: Alert description
        - area_geojson: GeoJSON of affected area
        - issued_at: ISO datetime when alert was issued
        - expires_at: ISO datetime when alert expires (optional)
        """
        return {
            'alert_id': str(raw_alert.get('alert_id', raw_alert.get('id', ''))),
            'alert_type': raw_alert.get('alert_type', 'general'),
            'severity': raw_alert.get('severity', 'info'),
            'title': raw_alert.get('title', 'PAGASA Weather Advisory'),
            'description': raw_alert.get('description', ''),
            'area_geojson': raw_alert.get('area_geojson', raw_alert.get('area', {})),
            'issued_at': raw_alert.get('issued_at', raw_alert.get('issued', timezone.now().isoformat())),
            'expires_at': raw_alert.get('expires_at', raw_alert.get('expires', None)),
            'source': 'PAGASA',
            'raw_data': raw_alert,
        }


class AutoSurgeTriggerService:
    """
    Service for automatically creating SurgePeriod records based on weather alerts.

    Single Responsibility: Only handles auto-surge trigger logic.
    Open/Closed: Trigger matching logic is in AutoSurgeTrigger.matches_alert().
    """

    def __init__(self):
        pass

    def evaluate_triggers(self, alerts):
        """
        Evaluate all active AutoSurgeTrigger rules against the given weather alerts.

        For each matching trigger, creates a SurgePeriod if one doesn't already
        exist for this trigger + alert combination, and creates a SurgeNotification.

        Returns a list of created SurgePeriod objects.
        """
        from django.utils import timezone as tz

        created_surges = []
        triggers = AutoSurgeTrigger.objects.filter(is_active=True, is_deleted=False)

        for trigger in triggers:
            for alert in alerts:
                if not trigger.matches_alert(alert):
                    continue

                # Check if a surge period already exists for this trigger+alert combo
                existing = SurgePeriod.objects.filter(
                    name__icontains=f'Auto: {trigger.name}',
                    surge_type=SurgePeriod.SurgeType.WEATHER,
                    is_deleted=False,
                ).first()

                if existing:
                    # Update existing surge period instead of creating duplicate
                    existing.is_active = True
                    existing.multiplier = max(existing.multiplier, trigger.surge_multiplier)
                    existing.end_time = tz.now() + timedelta(hours=trigger.duration_hours)
                    existing.save(update_fields=['is_active', 'multiplier', 'end_time', 'updated_at'])
                    created_surges.append(existing)
                    continue

                # Create new surge period
                now = tz.now()
                end_time = now + timedelta(hours=trigger.duration_hours)

                surge = SurgePeriod.objects.create(
                    name=f'Auto: {trigger.name} - {alert.title}',
                    surge_type=SurgePeriod.SurgeType.WEATHER,
                    multiplier=trigger.surge_multiplier,
                    area_geojson=trigger.area_geojson or alert.area_geojson,
                    start_time=now,
                    end_time=end_time,
                    is_active=True,
                    created_by=trigger.created_by,
                )
                created_surges.append(surge)

                # Create notification
                SurgeNotification.objects.create(
                    surge_period=surge,
                    notification_type=SurgeNotification.NotificationType.WEATHER_SURGE,
                    recipient_type=SurgeNotification.RecipientType.ALL,
                    title=f'Bagyo Mode Activated: {surge.name}',
                    message=(
                        f'A weather alert ({alert.severity} {alert.alert_type}) has triggered '
                        f'automatic surge pricing. Multiplier: {surge.multiplier}x '
                        f'until {end_time.strftime("%B %d, %Y %I:%M %p")}.'
                    ),
                )

                logger.info(
                    f'Auto-surge triggered: {surge.name} (multiplier={surge.multiplier}x) '
                    f'due to alert {alert.alert_id}'
                )

        return created_surges

    def run_auto_surge_cycle(self):
        """
        Run a complete auto-surge cycle:
        1. Fetch weather alerts from PAGASA
        2. Evaluate triggers against alerts
        3. Create surge periods and notifications as needed

        Returns the number of surge periods created/updated.
        """
        weather_service = PAGASAWeatherService()
        raw_alerts = weather_service.fetch_weather_alerts()

        # Normalize and save alerts
        alerts = []
        for raw in raw_alerts:
            normalized = weather_service.normalize_alert(raw)
            alert, created = WeatherAlert.objects.update_or_create(
                alert_id=normalized['alert_id'],
                defaults={
                    'alert_type': normalized['alert_type'],
                    'severity': normalized['severity'],
                    'title': normalized['title'],
                    'description': normalized['description'],
                    'area_geojson': normalized['area_geojson'],
                    'issued_at': normalized['issued_at'],
                    'expires_at': normalized['expires_at'],
                    'is_active': True,
                    'source': normalized['source'],
                    'raw_data': normalized['raw_data'],
                },
            )
            alerts.append(alert)

        # Mark old alerts as inactive
        WeatherAlert.objects.filter(is_deleted=False).exclude(
            id__in=[a.id for a in alerts]
        ).update(is_active=False)

        # Evaluate triggers against current alerts
        created_surges = self.evaluate_triggers(alerts)

        return len(created_surges)


# Singleton instances for use by management commands and views
pagasa_weather_service = PAGASAWeatherService()
auto_surge_trigger_service = AutoSurgeTriggerService()