import io
from core.models import Project
from api.services.localisation_formats import parse_file
from api.services.localisation_formats.canonical import apply_import

project = Project.objects.get(id=4)
user = project.owner
print("Project:", project.title, "Owner:", user.username)

csv_text = """Key,Id,Shared Comments,English(en),Turkish(tr),Spanish(es),French(fr)
mainMenu.play,,namespace: mainMenu,Play,Oyna,Jugar,
mainMenu.settings,,namespace: mainMenu,Settings,Ayarlar,,
mainMenu.exit,,namespace: mainMenu,Exit,Çıkış,Salir,Quitter
hud.health,,namespace: hud,Health,Can,,
hud.score,,namespace: hud,Score,Skor,Puntuación,
hud.gameOver,,namespace: hud,Game Over,Oyun Bitti,,Game Over
settings.audio,,namespace: settings,Audio,Ses,,
settings.graphics,,namespace: settings,Graphics,,Gráficos,
settings.controls,,namespace: settings,Controls,Kontroller,,
dialogue.welcome,,namespace: dialogue,Welcome to the game!,Oyuna hoş geldin!,,
"""

from api.locale_registry import resolve_project_locales, resolve_source_locale
from api.views import _project_workspace_state_readonly

state = _project_workspace_state_readonly(project)
blob = state.data or {} if state else {}
locales = resolve_project_locales(blob)
source_locale = resolve_source_locale(blob)
print("Target locales:", [l.code for l in locales])

parsed = parse_file('unity_csv', csv_text.encode('utf-8'), project_locales=locales, source_locale=source_locale)
print("Parsed entries:", len(parsed.entries), "warnings:", parsed.warnings)

# Commit keys + Turkish translations first
result, conflict = apply_import(project, parsed, language='tr', user=user, import_keys=True, import_translations=True)
print("TR commit:", result.to_dict(), "conflict:", conflict)

# Then Spanish and French translations (keys already in place)
result2, conflict2 = apply_import(project, parsed, language='es', user=user, import_keys=False, import_translations=True)
print("ES commit:", result2.to_dict(), "conflict:", conflict2)

result3, conflict3 = apply_import(project, parsed, language='fr', user=user, import_keys=False, import_translations=True)
print("FR commit:", result3.to_dict(), "conflict:", conflict3)
