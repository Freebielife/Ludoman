# Ludoman Observatory

## О проекте / токене

LUDOMAN (1000Ludoman) — мем-токен в сети TON, ориентированный на игровое сообщество. По официальному сайту и метаданным проект стремится объединять игроков Web2 и Web3 через участие в жизни сообщества, конкурсы и совместные активности.

Контракт в TON: `EQDbKihXMZuNfl7m7VcNrHIyYYYgCFPhccIqNN_ocNn-PBCb`.

Описание составлено по первичным источникам проекта и метаданным контракта. Проверено: **2026-11-22**.

Источники:

- <https://1000ludoman.xyz/>
- <https://tonapi.io/v2/jettons/EQDbKihXMZuNfl7m7VcNrHIyYYYgCFPhccIqNN_ocNn-PBCb>

> **Общая основа вынесена:** новые обсерватории создаём из
> [TON-Observatory-Template](https://github.com/Freebielife/TON-Observatory-Template).
> Этот репозиторий — самостоятельный проект Ludoman. Его оформление, DEV-метка и
> прочие специальные настройки не изменяют основу будущих сайтов. Локальные
> скрипты генератора сохранены для совместимости; актуальные правила и развитие
> общей основы находятся в отдельном репозитории.

Обозреватель LUDOMAN на русском и английском. [Открыть или скачать готовый HTML из репозитория](https://raw.githubusercontent.com/Freebielife/Ludoman/main/index.html). Для публикации в TON Sites загрузите этот файл как корневой `index.html` в Resistance Tools.

В HTML встроены стили, скрипты, эмблема и последний снимок. При открытии страница проверяет обновления в GitHub каждые пять минут и по кнопке «Обновить». GitHub Actions собирает снимок через обновление исходников или ручной запуск. Внешний планировщик Cloudflare может запускать обновления по настроенному интервалу; точный график следует проверять по журналу Actions.

## Данные

- Лента, статистика за 24 часа и рейтинг продавцов учитывают успешные прямые свопы LUDOMAN/GRAM в отслеживаемых пулах STON.fi и DeDust. Подтверждённые сжигания берутся из транзакций мастер-контракта.
- График рассчитывает оценку по формуле «цена сделки в основном пуле STON.fi × текущее общее предложение». Режим USD умножает эту оценку на доступный на соответствующий момент курс GRAM/USD по CoinGecko. Данные CoinGecko за год имеют дневную детализацию. Общее предложение включает заблокированные токены.
- Золотая метка четырёхзначного `.ton` подтверждается по владельцу NFT в корневой коллекции TON DNS.
- Метка `+888` подтверждается по владельцу NFT из коллекции Anonymous Telegram Numbers. Кошельки ленты и рейтингов проверяются очередью, поиск кошелька также проверяет NFT через TonAPI.
- Метка `DEV` назначена владельцем сайта кошельку `UQD5p2Uq4b4KjKxMkivHMqP8verJ0Gl_Uegim0WKyRduBHBa` только в Ludoman. Его операции, позиции в рейтингах и результат поиска выделяются красной анимированной рамкой и полупрозрачным фоном DEV. Метка доступна в фильтре операций; генератор исключает эту настройку из других проектов.
- По регламенту обновления v12 (05.12.2026): STON.fi/DeDust через DEX Screener, Moon.cx и TONCO проверяются раз в сутки; при сбое сохраняются последние подтверждённые значения. Индексатор TONCO может быть недоступен; это не означает ноль пулов. TON Raffles и JVault проверяются ежедневно, исходная on-chain методология Ludoman сохранена: остатки токенов в lock-контрактах и principal JVault с заявками на вывод. Каталожный TVL того же JVault пула не суммируется повторно. В проверке 05.12 on-chain остаток заморозки 204 млн отличается от каталожных 173,5 млн; отображается проверенный остаток. Дополнительная информация над графиком не добавляется, оценка всего выпуска называется FDV.
- Эмблема и рисунок для баннера основаны на [изображении из метаданных токена](https://github.com/Freebielife/Logo-Ludo/blob/5a675433afa00797d62aac90227fe151ae3d282e/Logo.jpg).

## Проверка перед публикацией обсерватории нового токена

- Сверьте мастер-контракт, адреса торговых пулов и обе стороны каждой пары.
- Проверьте наличие стейкинга и заморозки. Сверьте принадлежность контрактов токену и суммы по данным контрактов. Подключите подтверждённые источники, укажите их в карточках по образцу Ludoman и проверьте, что первый снимок показывает фактические суммы. Если источник отсутствует или не удалось его подтвердить, показывайте «—» до подтверждения.
- Проверьте дневное обновление каждой подключённой секции и сохранение последнего успешного снимка при ошибке источника.

## Сборка

```sh
python3 collect.py
python3 build.py
python3 verify.py
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

## Шаблон для новых токенов

Теперь предусмотрен **генератор независимых обсерваторий**: он автоматически создаёт новый проект с той же визуальной системой, но без логотипа, NFT-меток, социальных ссылок, кошельков сервисов, пулов и статистики Ludoman. Параметры нового токена находятся в одном JSON-файле; исходники Ludoman вручную менять не нужно.

Пример команды:

```sh
python3 scripts/scaffold_observatory.py --config /path/to/new-token.json --output /path/to/new-observatory
```

Схема конфигурации, проверки и ограничения: [docs/NEW_PROJECT_FACTORY.md](docs/NEW_PROJECT_FACTORY.md). До проверки контрактов новый проект не получает вымышленные показатели стейкинга или APR.

## Reusable foundation 1.1.0

New sites use the contract-driven generator described in [FOUNDATION_V1.md](docs/FOUNDATION_V1.md). It generates isolated sources, collects data and verifies one standalone HTML. Holders start at 10 and expand to top 20. Existing Ludoman and KITO outputs are not migrated by these factory changes.

Branding is required for new sites: the hero logo must come from token metadata or the project website, section flags must be explicitly selected independently, and the project's Telegram channel must be present. See [BRANDING_STANDARD.md](docs/BRANDING_STANDARD.md).


## V2 completion, 20 December 2026

See [release details and data limitations](docs/V2-20261220.md) and the [canonical change specification](docs/TON-observatories-changes.md). Run `python3 qa/v2_acceptance.py` after building for mobile/desktop and offline acceptance.
