---
name: repaer
description: Use when working with REAPER projects on Windows, Studing Guitar, RPP files, MIDI, tracks, FX or routing, or when guitarist MCP reports BRIDGE_OFFLINE, missing heartbeat, ROOT_UNAVAILABLE or a partial write.
---

# REAPER на Windows

Основной способ работы — MCP `guitarist`. Для каждого поддерживаемого шага используй его, если пользователь не выбрал другой способ. Вкладка REAPER с несохранёнными изменениями — источник актуального состояния.

## Связь Codex → сервер guitarist → bridge.lua → REAPER

Найди mcp__guitarist__* и сверяй схемы текущей версии. Начни с doctor. Связь подтверждают mcp:true, heartbeat:true, ожидаемые профиль и версия, успешный project_read. Проверь также hint. При сбое выполни подходящую ветку и повтори проверку.

| Симптом | Действие |
|---|---|
| Нет инструментов или ошибка транспорта MCP | Повтори поиск. Проверь раздел [mcp_servers.guitarist] в конфигурации Codex, наличие command и файла из args. В каталоге установленной версии рядом с dist запусти через PowerShell локальную диагностику `& .\node.exe .\scripts\doctor.mjs`. Если локально связь есть, переподключи только guitarist через клиент, когда такая команда доступна. Заново найди инструменты и вызови doctor. Отдельный запуск server.js в терминале не подключает его к клиенту. |
| REAPER_NOT_RUNNING, BRIDGE_OFFLINE, heartbeat:false | Вызови reaper_ensure, затем doctor. При launched:false проверь процесс и окно, включая запуск, загрузку FX и модальные окна. Если процесса действительно нет и запуск через MCP не удался, открой один раз reaperExe из настроек. После загрузки повторяй doctor с интервалом 2–3 с до 30 с, остановись при успехе. |
| REAPER открыт, связи всё ещё нет | Проверь настройки и Actions по инструкции ниже. При зависшем мосте устрани блокирующую причину и снова проверь doctor. Не закрывай проекты, не завершай REAPER и посторонние процессы Node. |
| AMBIGUOUS_BRIDGE, INVALID_HEARTBEAT даже в hint, PROFILE_MISMATCH, VERSION_MISMATCH | Приостанови запись. Сопоставь профиль, версии, экземпляры REAPER и запущенные действия. Останови через Actions только однозначно опознанный лишний или несовместимый мост вне активной операции. При неопределённости уточни выбор. Не удаляй каталоги bridge-* и журналы операций. |
| ROOT_UNAVAILABLE при рабочем project_read | Сверь projectsRoot для project_list/create/open и importRoot для score_sources. Проверь доступ к нужной папке отдельно. Используй локальное чтение партитуры или вкладку REAPER для пути вне этих корней. Продолжай по MCP в целевой вкладке. |

Настройки ищи в %LOCALAPPDATA%\GuitaristAssistant\settings.json реального пользователя. При перенаправлении в песочницу проверь %USERPROFILE%\AppData\Local\GuitaristAssistant. Если локальный doctor показывает ENOENT с путём #!sandbox, повтори диагностику в реальном профиле с нужными разрешениями. При рабочем MCP не перезапускай мост из-за этого сообщения. Сверь resourcePath с Options → Show REAPER resource path. В Actions → Show action list найди bridge.lua и проверь, запущен ли он. Если зарегистрирован и остановлен, нажми Run один раз. Если отсутствует, выбери New action → Load ReaScript → Run для совместимого файла со всеми соседними модулями. Для Full 0.1.1 это resourcePath\Scripts\GuitaristAssistant\0.1.1-v3-full\bridge.lua, профиль main, протокол 3. После обновлений проверь фактическую версию. Не запускай вторую копию работающего моста.

## Работа с проектом

1. Сверь project_read, полный filename, вкладку, sessionProjectId, revision, trackId и состояние транспорта. Перед правкой перечитай состояние, для музыки запроси project_map. После смены вкладки, восстановления связи, внешних правок и Save As получи новые ID и ревизию. Не применяй устаревший preview.
2. Проверь открытые вкладки. Используй существующую или project_open. Для нового проекта используй project_create только при точном совпадении целевого пути, доступном корне, свободном имени и capabilities.create. Иначе создай отдельную пустую вкладку в REAPER. Проверь её через project_read. project_init применяй только к пустому проекту.
3. Для MIDI используй reaper-midi, для фортепиано также reaper-piano. Для эффектов проверь fx_catalog, fx_list, fx_presets перед fx_edit. Вызовы с operationId требуют уникальный UUID. Сохрани идентификаторы операций и предпросмотров.
4. При TIMEOUT после записи, partial или VERIFY_FAILED проверь operation_status по ID операции (для music_apply в версии 0.1.1 это previewId), затем project_read и фактические объекты. Если ID клипа потерян, используй music_read_selection с trackId и rangeQN, затем music_read. Сравни содержимое перед исправлением. Слепой повтор или откат может задвоить ноты или уничтожить правки.
5. Если шаг недоступен после диагностики, выполни только его через Lua или интерфейс после проверки вкладки. Вернись к MCP при первой возможности. При неоднозначной цели останови запись. При ручной работе с окнами используй computer-use.

## Сохранение

Единственный корень записи RPP — %USERPROFILE%\Downloads\Studing Guitar. Читать можно откуда угодно. Существующий проект внутри корня сохраняй в тот же файл. Новый или внешний — в Studing Guitar\<Название>\<Название>.rpp. При коллизии или недоступности оставь правки во вкладке до восстановления доступа или выбора свободного имени. Временные RPP вне корня запрещены.

Пример для папки с партитурой при projectsRoot = Studing Guitar\GA-Tests. Открой пустую вкладку через REAPER, задай сетку и MIDI через MCP, сохрани через [repaer.lua](scripts/repaer.lua). Не создавай копию в GA-Tests. music_apply само по себе не гарантирует запись на диск.

Для сохранения активной вкладки запусти модуль через Actions → Show action list → New action → Load ReaScript → Run. Держи рядом [check-project-path.ps1](scripts/check-project-path.ps1). В собственном Lua подключай модуль по абсолютному пути через assert(loadfile(path))("module"), вызови prepare(project, title) перед изменениями и save(plan) после именованного блока отмены. Для уже сохранённой вкладки внутри корня опусти title. При ошибке оставь вкладку открытой.

Перечитай RPP, сверь путь и изменённые объекты. Для переноса из другой папки проверь медиа после повторного открытия. Сохрани исходник и медиа. Сообщи полный путь, результаты проверки и оставшиеся ограничения. [Справочник Cockos](https://www.reaper.fm/sdk/reascript/reascripthelp.html)
