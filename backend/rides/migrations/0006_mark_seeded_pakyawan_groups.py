from django.db import migrations


def mark_seeded_groups(apps, schema_editor):
    """Mark Pakyawan groups created by seeded 'Pakyawan Passenger One' accounts as is_seeded=True."""
    PakyawanGroup = apps.get_model('rides', 'PakyawanGroup')
    User = apps.get_model('accounts', 'User')

    seeded_users = User.objects.filter(full_name='Pakyawan Passenger One')
    seeded_group_ids = list(
        PakyawanGroup.objects.filter(ride__passenger__in=seeded_users).values_list('id', flat=True)
    )
    PakyawanGroup.objects.filter(id__in=seeded_group_ids).update(is_seeded=True)
    print(f"Marked {len(seeded_group_ids)} Pakyawan groups as seeded")


class Migration(migrations.Migration):

    dependencies = [
        ('rides', '0005_add_is_seeded_to_pakyawan_group'),
    ]

    operations = [
        migrations.RunPython(mark_seeded_groups, migrations.RunPython.noop),
    ]
