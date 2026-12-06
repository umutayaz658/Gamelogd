from django.core.management.base import BaseCommand
from api.models import LibraryEntry


class Command(BaseCommand):
    help = (
        "One-off data repair for LibraryEntry.platform: a now-removed code path in "
        "ReviewViewSet._sync_library_status used to copy a review's free-text platform "
        "tag (e.g. 'PC', 'PlayStation 4', 'Game Boy Advance' — picked from the game's own "
        "IGDB platform list) onto the shared library entry's platform field, even "
        "overwriting entries that were legitimately Steam/Xbox-synced. This resets every "
        "entry's platform label back to what it should be: 'Steam'/'Xbox' (optionally "
        "both, comma-joined, matching services/steam.py's and services/xbox.py's own "
        "convention) for entries with real sync playtime, 'Manual' for everything else."
    )

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Show what would change without saving')

    def handle(self, *args, **options):
        dry_run = options.get('dry_run', False)

        entries = LibraryEntry.objects.exclude(platform__in=('Steam', 'Xbox', 'Manual', 'Steam, Xbox'))
        total = entries.count()
        self.stdout.write(f'Found {total} entries with a non-standard platform label.')

        fixed = 0
        for entry in entries.iterator():
            if entry.steam_playtime > 0 and entry.xbox_playtime > 0:
                correct = 'Steam, Xbox'
            elif entry.steam_playtime > 0:
                correct = 'Steam'
            elif entry.xbox_playtime > 0:
                correct = 'Xbox'
            else:
                correct = 'Manual'

            if correct == entry.platform:
                continue

            if dry_run:
                self.stdout.write(f'  WOULD SET entry {entry.id} ("{entry.game.title}"): "{entry.platform}" -> "{correct}"')
            else:
                entry.platform = correct
                entry.save(update_fields=['platform'])
                self.stdout.write(f'  SET entry {entry.id} ("{entry.game.title}"): -> "{correct}"')
            fixed += 1

        self.stdout.write(self.style.SUCCESS(f'{"Would fix" if dry_run else "Fixed"} {fixed}/{total} entries.'))
