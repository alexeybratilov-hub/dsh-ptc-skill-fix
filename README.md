# dsh-ptc-skill-fix

> Подробная установка, обновление и удаление: [INSTALL.md](INSTALL.md). Требуется DSH `^0.4.0-rc.1`.

Небольшой бандл-плагин DSH, исправляющий конфликт PTC-режима с каталогом навыков.

## Проблема

В активном пресете `ptc` напрямую можно вызвать только `run_code`, а `skill` — это SDK-биндинг (`tools.skill`). Встроенный `dsh-tool-skill` всё равно добавляет в каталог инструкцию «call the `skill` tool», и модель, следуя ей, получает `Error: unknown tool "skill"; tools you can call directly: run_code`.

## Что делает плагин

- добавляет в системный промпт правило: в PTC грузить навыки через `inspect(await tools.skill({ name }))` внутри `run_code` (без `inspect` результат `run_code` не попадает в контекст), прямой вызов `skill` даёт `UNKNOWN_TOOL`;
- оборачивает `agent/pre-step` (`prepend: true`) и переписывает в свежих сообщениях каталога навыков (`source.kind === 'skill-catalog'`) только footer после `</available_skills>` для PTC-агентов: старый совет заменяется на `inspect(await tools.skill({ name: "<exact ...>" }))` внутри `run_code`; список навыков и их описания не изменяются;
- не трогает native-сессии (где `skill` действительно вызывается напрямую) и уже сохранённые каталоги старых сессий (для них работает системная подсказка).

## Проверка

```powershell
node --check index.js
npm test
```

Ожидается: 4 теста, pass 4, fail 0.
