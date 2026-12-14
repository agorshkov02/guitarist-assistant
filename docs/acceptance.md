# 14 декабря 2026 · 8.3 · Сборка на имеющейся Windows

Node 24.14.0, npm 10.2.4. npm run build, npm run typecheck, npm --prefix voice run typecheck, npm test 102/102, npm run package:core, npm run package:win, node --test tests/package-core.test.ts tests/package.test.ts 2/2. Новая локальная сборка сохраняет номер 0.1.1 и протокол 3. Исходные архивы не заменены. SHA-256 в файлах рядом с ZIP. Установка на чистую Windows и portable, проверка после перезагрузки и запись не выполнены.

Обновлены settings.lua, music.lua, fx.lua и добавлен identity.lua в двух установленных каталогах. Резервные копии прежних файлов имеют окончание .preQA1412. Хеши четырёх файлов совпали в исходниках и обеих копиях. Обновлён dist/notation/pages.js с резервной копией .preQA1412. Уже открытый процесс MCP может держать прежний JavaScript до перезапуска.
