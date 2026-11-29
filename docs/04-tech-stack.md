# 04. Техническая документация: архитектура и стек (Android)

Версия: 1.0 (2026-11-29).

---

## 1. Архитектура

### 1.1. Общий подход: Clean Architecture + MVI (UDF)

- **Слои:** `presentation` (Compose UI + ViewModel) → `domain` (use-cases + модели + репозитории-интерфейсы) → `data` (реализации репозиториев: Room, DataStore, сеть, файлы).
- **UI-стейт:** MVI-подход (один immutable `UiState` на экран + single `UiEvent`/`Effect`); во время тренировки состояние сессии — отдельный `SessionStore` (StateFlow), переживающий смену конфигурации и смерть процесса (persisted).
- **Поток данных:** односторонний (Unidirectional Data Flow); Room как SSOT — UI всегда читает Flow из БД, запись только через репозитории.
- **Модульность (Gradle, type-safe, version catalog + convention plugins):**

```
:app                       // сборка, навигационный граф, DI-агрегация
:core:designsystem         // тема (Material 3), токены, компоненты (SetEntryField, RestTimerChip, MuscleBodyView…)
:core:common               // утилиты, dispatcher'ы, Result-типы, слой единиц измерения
:core:database             // Room: entities, DAO, migrations, сид-данные
:core:datastore            // настройки, флаги онбординга
:core:domain               // модели, use-cases, репозитории (интерфейсы)
:core:data                 // реализации репозиториев + sync-слой
:core:notifications        // каналы, Foreground Service таймера
:feature:onboarding
:feature:home
:feature:programs
:feature:exercises
:feature:workout           // Session Mode + timer (ядро приложения)
:feature:journal
:feature:measurements
:feature:stats
:feature:settings
:feature:calculators
:wear [PRO]                // Wear OS-компаньон, общение через Data Layer API
```

Правила зависимостей: feature-модули зависят только от `core:*` и не зависят друг от друга; навигация — через route-объекты в `core:common` (или `core:navigation`).

### 1.2. Ключевые архитектурные решения (ADR-шортлист, полные ADR завести в `docs/adr/`)

| # | Решение | Обоснование |
|---|---|---|
| ADR-1 | Room вместо SQLDelight | Зрелость, Flow-интеграция, миграции, KSP |
| ADR-2 | UUIDv7 PK + soft-delete + updated_at с первого дня | Бесплатная готовность к синку, стабильные ссылки |
| ADR-3 | Кг — внутренняя единица хранения; конвертация на UI-границе | Устраняет боль GymUp с несогласованными единицами |
| ADR-4 | Rest timer — Foreground Service + persisted SessionStore | Таймер выживает при блокировке экрана/убийстве процесса |
| ADR-5 | Session Mode — отдельный back-граф | Исключает случайные переходы во время тренировки |
| ADR-6 | PR и агрегаты пересчитываются при завершении тренировки | Источник истины — журнал; таблицы — оптимизация чтения |
| ADR-7 | Сид-данные упражнений — JSON-ассеты в APK | Офлайн с первого запуска; обновление каталога версионируется |
| ADR-8 | Синк-слой за интерфейсом `SyncEngine` | MVP не знает о бэкенде; бэкенд подключается как плагин (Supabase/Ktor) |

---

## 2. Стек технологий

| Область | Выбор | Примечание |
|---|---|---|
| Язык | **Kotlin 2.x**, JDK 17 | |
| UI | **Jetpack Compose + Material 3**, adaptive layouts | Тёмная тема по умолчанию; type-safe Navigation Compose |
| DI | **Hilt** | |
| Асинхронность | Coroutines + Flow, Dispatchers через DI | |
| БД | **Room 2.7+ (KSP)** + FTS5 для поиска упражнений | Схема-экспорт JSON в VCS |
| Настройки | DataStore (Preferences + Proto) | |
| Графики | **Vico** (Compose) + Canvas для radar/heatmap | Оценить к моменту интеграции альтернативы |
| Таймер/фон | Foreground Service, WorkManager, AlarmManager (exact, с разрешениями Android 12+), пост-уведомления с actions | Каналы: «Тренировка», «Напоминания» |
| Изображения | Coil (Compose), кэш медиа упражнений | |
| Сеть (PRO) | Ktor Client | Официальный SDK Supabase поверх Ktor |
| Бэкенд (PRO) | **Supabase** (Postgres + Auth + Storage + Realtime) | Альтернатива-план Б: собственный Ktor-сервис + Postgres (важно для RU-хостинга/152-ФЗ); схема БД совместима |
| Монетизация | Google Play Billing + **RuStore Billing** (адаптер-фасад) | Entitlements — серверная проверка, локальный grace |
| Аналитика/краши | AppMetrica (RU) + Crashlytics | Телеметрия opt-in |
| Тесты | JUnit5, MockK, Turbine, Room in-memory, Compose UI tests, **Paparazzi** (скриншот-тесты дизайн-системы) | |
| Статический анализ | ktlint + detekt | Конфиги в VCS, прогон в CI |
| CI/CD | GitHub Actions: lint → unit → screenshot → assembleDebug → (release: подпись, mapping, публикация в internal track / RuStore) | Секреты — GitHub Secrets |
| Прочее | Compose compiler metrics (perf-контроль), Baseline Profiles, R8 full mode | |

**SDK-границы:** minSdk 26 (Android 8.0), target/compile — latest stable (35+). Wear OS — minSdk 26 тоже.

---

## 3. Ключевые технические решения (детали)

### 3.1. Активная тренировка и таймер
- `WorkoutSessionStore` (singleton, Hilt): текущая сессия (workoutId, порядок упражнений, введённые подходы, таймер-стейт) — `StateFlow`, снапшоты в Room на каждое значимое действие (автосейв, не только при завершении).
- Rest timer: `RestTimerService` (Foreground Service) — отсчёт, уведомление с прогрессом и действиями «+30 сек», «Пропустить»; по завершении — звук/вибрация (настройка). Точность — AlarmManager exact для финального сигнала (разрешение `SCHEDULE_EXACT_ALARM` запрашивать деликатно, fallback — inexact).
- Суперсеты: один таймер на `superset_group`; UI гарантирует единственный активный таймер (глобальный RestTimerController) — прямое устранение боли GymUp.

### 3.2. Офлайн-first и синхронизация [PRO]
- Все репозитории читают Room; интерфейсы `SyncEngine { push(batch), pull(since) }`.
- Outbox-паттерн (`sync_outbox`) + WorkManager (NetworkType.CONNECTED, exponential backoff), батчи ≤ 100 строк.
- Конфликты: LWW по `updated_at` + сущностные правила (сеты никогда не сливаются, только заменяются); delete — soft (`deleted_at`).
- Бэкенд: Supabase с Row Level Security по `user_id`; в РФ-варианте — self-hosted Ktor+Postgres (одинаковая схема).

### 3.3. Поиск упражнений
- `exercises_fts` (FTS5, токенизация RU/EN, нормализация е→е и т.п.) + ранжирование: избранное и «недавние» выше; поисковый экран без промежуточных шагов (устранение боли «через группу мышц и 2–3 экрана»).

### 3.4. Слой единиц измерения
- `core:common.units`: `Weight(kg)`/`Weight(lb)` value-классы, форматирование по локали и настройке пользователя; хранение всегда кг; конвертация только на UI-границе — защита от багов GymUp с несогласованными единицами.

### 3.5. Контентная база
- Артефакт `content/exercises/*.json` (500–700 позиций): id, ru/en названия + алиасы, мышцы (primary/secondary + involvement), оборудование, механика, сложность, инструкция, медиа-файл. Готовится отдельно (роль: контент-менеджер + валидатор-скрипт в CI: валидность схемы, уникальность алиасов, все мышцы существуют).

---

## 4. Качество и релизный процесс

- **Definition of Done для фичи:** юнит-тесты домена/данных, UI-тест ключевого сценария, скриншот-тесты компонентов, локализация RU+EN, офлайн-работоспособность, доступность (48dp/контраст/TalkBack), ревью decider'а.
- **Ветки:** trunk-based-lite — `main` защищён, фичи через short-lived ветки/PR; каждый PR — чек CI.
- **Бета:** Play Internal Testing + RuStore beta, сбор обратной связи (in-app форма), метрики активации.
- **Наблюдаемость:** opt-in аналитика (события: start_workout, log_set, finish_workout, timer_skipped…), Crashlytics/AppMetrica, собственный лог-файл по запросу пользователя (для диагностики багов).
