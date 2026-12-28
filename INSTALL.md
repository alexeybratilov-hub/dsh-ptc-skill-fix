# Установка dsh-ptc-skill-fix — корректная загрузка навыков в PTC-режиме

Пакет: `dsh-ptc-skill-fix` · версия `1.0.0` · совместимость с DSH `^0.4.0-rc.1`. Для DSH 0.4 требуется Node.js 24.22.3+ (или 26.13.1+).

## Требования

- Дополнительных внешних сервисов и учётных данных не требуется.

## 1. Установка из GitHub Release (рекомендуется)

1. Скачайте на странице релизов
   [`dsh-ptc-skill-fix-1.0.0.tgz`](https://github.com/alexeybratilov-hub/dsh-ptc-skill-fix/releases/latest) и файл
   `SHA256SUMS` из того же релиза.
2. Проверьте целостность архива. В PowerShell:

   ```powershell
   $file = '.\dsh-ptc-skill-fix-1.0.0.tgz'
   (Get-FileHash $file -Algorithm SHA256).Hash.ToLower()
   Select-String -Path .\SHA256SUMS -Pattern ([regex]::Escape('dsh-ptc-skill-fix-1.0.0.tgz'))
   ```

   Строка в `SHA256SUMS` должна содержать тот же SHA-256 (сравнение без учёта регистра).
   В Linux/macOS: `sha256sum -c SHA256SUMS`.
3. Установите пакет в профиль DSH (обычно `desktop`):

   ```powershell
   dsh plugin --profile desktop add .\dsh-ptc-skill-fix-1.0.0.tgz
   ```

   Для другого профиля замените `desktop` на его имя. Если команда `dsh` недоступна в PATH, используйте Plugin Manager в DSH (Plugins → добавить плагин → локальный путь) или `plugin_manager` `action: install_bundle` с абсолютным путём к распакованной папке/архиву.
4. Перезапустите DSH (для клиентских плагинов также обновите страницу). В Plugins или через `plugin_manager list_plugins` убедитесь, что строка плагина активна (`active`).
5. Проверьте работу:
   - В PTC-сессии попросите агента загрузить навык и проверьте, что он использует `inspect(await tools.skill(...))`, а не прямой вызов `skill`.

## 2. Установка из исходников

```powershell
git clone https://github.com/alexeybratilov-hub/dsh-ptc-skill-fix.git
cd dsh-ptc-skill-fix
dsh plugin --profile desktop add .
```

Для разработки/сборки: node --check index.js; npm test (4 теста).

## 3. Что нужно знать после установки

- Плагин не требует настройки: он добавляет системную подсказку и переписывает footer каталога навыков для PTC-агентов, чтобы модель вызывала `inspect(await tools.skill({ name }))` внутри `run_code`.
- Native-сессии и старые сохранённые каталоги не затрагиваются.

## 4. Обновление и удаление

- **Обновление из релиза:** скачайте новый `.tgz` и `SHA256SUMS`, проверьте хеш. Если DSH не предлагает обновить пакет сам, удалите старую версию и установите новую:

  ```powershell
  dsh plugin --profile desktop remove dsh-ptc-skill-fix
  dsh plugin --profile desktop add .\dsh-ptc-skill-fix-1.0.0.tgz
  ```

  Пользовательские данные плагина при этом обычно сохраняются (см. раздел «Безопасность и данные»).
- **Обновление из git:** `git pull` в каталоге плагина, затем `dsh plugin --profile desktop add .` или перезагрузка профиля.
- **Удаление:** `dsh plugin --profile desktop remove dsh-ptc-skill-fix`; при необходимости удалите данные плагина вручную (см. ниже).

## 5. Безопасность и данные

- Плагин работает только с текстом подсказок, не делает сетевых и файловых операций.

## 6. Проверка и разработка

- В PTC-сессии попросите агента загрузить навык и проверьте, что он использует `inspect(await tools.skill(...))`, а не прямой вызов `skill`.
- node --check index.js; npm test (4 теста).

## Лицензия

MIT. См. файл [LICENSE](LICENSE) в репозитории.
