"""
Management command to fetch PAGASA weather alerts and run auto-surge trigger cycle.

Usage:
    python manage.py fetch_pagasa_alerts
    python manage.py fetch_pagasa_alerts --dry-run
"""

from django.core.management.base import BaseCommand
from analytics.services import auto_surge_trigger_service, pagasa_weather_service

logger = __import__('logging').getLogger('analytics')


class Command(BaseCommand):
    help = 'Fetch PAGASA weather alerts and run auto-surge trigger cycle'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Fetch alerts and evaluate triggers without creating surge periods',
        )
        parser.add_argument(
            '--alerts-only',
            action='store_true',
            help='Only fetch and store weather alerts, skip trigger evaluation',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        alerts_only = options['alerts_only']

        self.stdout.write('Fetching PAGASA weather alerts...')

        raw_alerts = pagasa_weather_service.fetch_weather_alerts()
        self.stdout.write(f'Fetched {len(raw_alerts)} raw alerts from PAGASA')

        # Normalize and save alerts
        from django.utils import timezone
        from analytics.models import WeatherAlert

        saved_count = 0
        for raw in raw_alerts:
            normalized = pagasa_weather_service.normalize_alert(raw)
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
            if created:
                saved_count += 1
                self.stdout.write(
                    f'  New alert: {alert.alert_type} - {alert.severity} - {alert.title}'
                )

        # Mark old alerts as inactive
        WeatherAlert.objects.filter(is_deleted=False).exclude(
            id__in=[a.id for a in WeatherAlert.objects.filter(is_deleted=False)]
        ).update(is_active=False)

        self.stdout.write(
            self.style.SUCCESS(f'Saved {saved_count} new weather alerts')
        )

        if alerts_only:
            self.stdout.write('Alerts-only mode: skipping trigger evaluation.')
            return

        if dry_run:
            self.stdout.write('Dry-run mode: evaluating triggers without creating surges.')
            triggers_evaluated = 0
            for trigger in __import__('analytics').models.AutoSurgeTrigger.objects.filter(is_active=True, is_deleted=False):
                matching = [
                    a for a in WeatherAlert.objects.filter(is_active=True, is_deleted=False)
                    if trigger.matches_alert(a)
                ]
                if matching:
                    self.stdout.write(
                        f'  Trigger "{trigger.name}" would match {len(matching)} alert(s)'
                    )
                    triggers_evaluated += 1
            self.stdout.write(f'Total triggers that would fire: {triggers_evaluated}')
            return

        # Run auto-surge cycle
        self.stdout.write('Running auto-surge trigger cycle...')
        created_count = auto_surge_trigger_service.run_auto_surge_cycle()
        self.stdout.write(
            self.style.SUCCESS(f'Auto-surge cycle complete. {created_count} surge period(s) created/updated.')
        )