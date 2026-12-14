# Навыки Codex для REAPER

| Навык | Назначение |
|---|---|
| [repaer](repaer/SKILL.md) | Проекты, сохранение, диагностика и восстановление связи с guitarist MCP |
| [reaper-midi](reaper-midi/SKILL.md) | Перенос партитур и табулатур в MIDI, проверка нот |
| [reaper-piano](reaper-piano/SKILL.md) | Фортепианное переложение и Analog Lab V с American Home Grand |

## Установка

Сначала [настройте Guitarist Assistant](../docs/windows.md). Скопируйте три папки из этого каталога в `%USERPROFILE%\.codex\skills`. Если одноимённые навыки уже установлены, сравните версии и сохраните свои правки. Откройте новый чат Codex.

Для сохранения через Lua создайте папку `%USERPROFILE%\Downloads\Studing Guitar`. Параметры projectsRoot и importRoot сервера остаются независимыми. Навыки не меняют их.

> $reaper-piano Перенеси ноты из приложенного изображения в новый проект «Этюд». Используй American Home Grand и проверь сигнал.

## Локальная цепочка рояля

Установите Analog Lab V с заводским пресетом American Home Grand. Для первого запуска достаточно выбрать пресет в самом плагине. Чтобы повторно использовать настройки из собственного сохранённого проекта, запросите у Codex путь и trackId через project_read. Затем в PowerShell 7 выполните команды.

```powershell
$skill = Join-Path $env:USERPROFILE '.codex\skills\reaper-piano'
$filename = Read-Host 'Полный путь к RPP'
$trackId = Read-Host 'trackId дорожки рояля вместе с фигурными скобками'
& "$skill\scripts\check-piano.ps1" -Path $filename -TrackId $trackId
& "$skill\scripts\export-piano.ps1" -Path $filename -TrackId $trackId
```

Скрипт распознаёт сохранённое состояние VST3i Analog Lab V с указанным заводским пресетом. Он создаёт `assets\American Home Grand.RfxChain` в установленном навыке и не перезаписывает существующий файл. Проект, локальная цепочка и сам плагин в репозиторий не входят.
