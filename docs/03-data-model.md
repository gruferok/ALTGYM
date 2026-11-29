# 03. Модель данных (схема БД)

Версия: 1.0 (2026-11-29). Реализация — Room (SQLite) как SSOT; схема спроектирована сразу под офлайн-синхронизацию.

## 0. Глобальные правила схемы

- Все PK — **UUIDv7** (генерируются клиентом; упорядоченность по времени пригодится для сортировки и синка). Совместимо с Postgres/Supabase на сервере.
- Каждая синхронизируемая таблица несёт: `user_id`, `created_at`, `updated_at` (мс, UTC), `deleted_at` (**soft-delete**, NULL = живая запись).
- Единицы: веса хранятся в **килограммах** (REAL); исходная единица ввода — `unit` на уровне подхода/замера; конвертация только на UI-границе.
- Перечисления (`enum`) — TEXT с проверкой на уровне репозитория + константы в домене.
- Пагинация/фильтрация: индексы по внешним ключам и датам (см. §3); полнотекстовый поиск упражнений — FTS4/FTS5-таблица `exercises_fts` (name + aliases).

## 1. ER-диаграмма (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ PROGRAMS : "создаёт/использует"
    USERS ||--o{ WORKOUTS : "проводит"
    USERS ||--o{ MEASUREMENTS : "записывает"
    USERS ||--o{ BODY_PHOTOS : "загружает"
    USERS ||--o{ USER_EQUIPMENT : "настроил"
    USERS ||--o{ REST_PRESETS : "настроил"

    MUSCLE_GROUPS ||--o{ EXERCISES : "primary_muscle_id"
    MUSCLE_GROUPS ||--o{ EXERCISE_MUSCLES : "secondary"
    EXERCISES ||--o{ EXERCISE_MUSCLES : ""
    EXERCISES ||--o{ PROGRAM_EXERCISES : ""
    EXERCISES ||--o{ WORKOUT_EXERCISES : ""
    EXERCISES ||--o{ PERSONAL_RECORDS : ""

    PROGRAMS ||--o{ PROGRAM_DAYS : ""
    PROGRAM_DAYS ||--o{ PROGRAM_EXERCISES : ""
    PROGRAMS ||--o{ WORKOUTS : "проведена по"

    WORKOUTS ||--o{ WORKOUT_EXERCISES : ""
    WORKOUT_EXERCISES ||--o{ SETS : ""
    WORKOUTS ||--o{ PERSONAL_RECORDS : "зафиксирован в"

    MEASUREMENTS }o--|| MEASUREMENT_PARAMS : "type"
```

## 2. Спецификация таблиц

### 2.1. Пользователь и настройки

**users** (локальная запись профиля; при PRO-синке отображается на аккаунт сервера)
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| email | TEXT? | NULL, если аккаунта нет (офлайн-режим) |
| name | TEXT | |
| locale | TEXT | 'ru'/'en' |
| unit_system | TEXT | 'kg'/'lb' |
| created_at / updated_at / deleted_at | INTEGER | мс UTC |

**settings** (key-value, локально, не синхронизируется в MVP)
| Поле | Тип | Описание |
|---|---|---|
| key | TEXT PK | напр. 'timer_default_sec', 'theme', 'rpe_enabled' |
| value | TEXT | JSON-значение |

**rest_presets**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT FK→users | |
| label | TEXT | «Отдых 90 сек» |
| seconds | INTEGER | |

**user_equipment** [PRO]
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT FK→users | |
| equipment | TEXT | enum: BARBELL, DUMBBELL, MACHINE, CABLE, KETTLEBELL, BAND, BODYWEIGHT, TRX… |
| note | TEXT? | название конкретного тренажёра |

### 2.2. Справочник упражнений

**muscle_groups** (иерархия для визуализации и Muscle Balance)
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | стабильные ID (напр. 'chest.upper') |
| parent_id | TEXT? FK→muscle_groups | NULL у корней |
| name_ru / name_en | TEXT | |
| region | TEXT | UPPER/LOWER/CORE |
| sort_order | INTEGER | |

**exercises**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| name | TEXT | основное название (по локали приложения) |
| name_ru / name_en | TEXT | для поиска |
| aliases | TEXT | JSON-массив алиасов |
| primary_muscle_id | TEXT FK→muscle_groups | |
| equipment | TEXT | enum оборудования |
| mechanic | TEXT | COMPOUND / ISOLATION |
| difficulty | TEXT | BEGINNER / INTERMEDIATE / ADVANCED |
| instructions | TEXT? | техника выполнения |
| media_url | TEXT? | изображение/GIF (встроенный asset или URL) |
| is_custom | INTEGER(0/1) | пользовательское |
| owner_user_id | TEXT? FK→users | NULL у сидовых |
| base_exercise_id | TEXT? FK→exercises | для «копии и правок» чужих упражнений |
| created_at / updated_at / deleted_at | INTEGER | |

**exercise_muscles** (many-to-many: второстепенные мышцы)
| Поле | Тип |
|---|---|
| exercise_id | TEXT FK→exercises |
| muscle_id | TEXT FK→muscle_groups |
| involvement | REAL? | степень вовлечения 0–1 (для heatmap) |

**exercises_fts** — FTS-индекс (name_ru, name_en, aliases), пересобирается триггерно.

### 2.3. Программы

**programs**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| owner_user_id | TEXT? FK→users | NULL у встроенных шаблонов |
| name | TEXT | |
| description | TEXT? | |
| goal | TEXT | HYPERTROPHY / STRENGTH / FAT_LOSS / GENERAL |
| level | TEXT | BEGINNER / INTERMEDIATE / ADVANCED |
| days_per_week | INTEGER | |
| duration_weeks | INTEGER? | |
| is_template | INTEGER(0/1) | встроенный каталог |
| color | TEXT? | акцент карточки |
| created_at / updated_at / deleted_at | INTEGER | |

**program_days**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| program_id | TEXT FK→programs, INDEX | |
| position | INTEGER | порядок дня |
| name | TEXT | «Push A» |

**program_exercises**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| day_id | TEXT FK→program_days, INDEX | |
| exercise_id | TEXT FK→exercises | |
| position | INTEGER | порядок |
| superset_group | INTEGER? | NULL = обычное; одинаковые ненулевые значения = один суперсет-блок |
| target_sets | INTEGER | |
| target_reps_min / target_reps_max | INTEGER? | |
| target_weight | REAL? | стартовый вес (кг) |
| rest_sec | INTEGER? | |
| rpe_target | REAL? | |
| tempo | TEXT? | напр. '2-0-2' |
| notes | TEXT? | |

### 2.4. Тренировки (журнал + активная сессия)

**workouts**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT FK→users, INDEX(user_id, started_at DESC) | |
| program_id | TEXT? FK→programs | |
| program_day_id | TEXT? FK→program_days | |
| name | TEXT | авто: «Push A — 29.11» |
| status | TEXT | IN_PROGRESS / FINISHED / ABORTED |
| started_at / finished_at | INTEGER | мс UTC |
| bodyweight | REAL? | вес тела в день тренировки |
| notes | TEXT? | |
| total_volume | REAL | денормализация (тоннаж) для дашборда |
| duration_sec | INTEGER? | денормализация |

**workout_exercises**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| workout_id | TEXT FK→workouts, INDEX | |
| exercise_id | TEXT FK→exercises | |
| position | INTEGER | |
| superset_group | INTEGER? | |
| notes | TEXT? | |

**sets** — сердце журнала
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| workout_exercise_id | TEXT FK→workout_exercises, INDEX | |
| position | INTEGER | |
| type | TEXT | NORMAL / WARMUP / DROPSET / AMRAP |
| is_done | INTEGER(0/1) | 0 = запланированный (из программы), 1 = выполненный |
| weight | REAL | кг (нормализовано) |
| unit | TEXT | 'kg'/'lb' — единица ввода |
| reps | INTEGER | |
| time_sec | REAL? | для тайм-андера/изометрии |
| distance_m | REAL? | для кардио-подобных |
| rpe | REAL? | 6.0–10.0 |
| rir | INTEGER? | 0–5 |
| completed_at | INTEGER? | |

### 2.5. Замеры и прогресс тела

**measurement_params** (справочник параметров)
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | 'bodyweight', 'bodyfat', 'waist', …, произвольные UUID |
| name_ru / name_en | TEXT | |
| unit | TEXT | 'kg', 'cm', '%' |
| group | TEXT | BODY / TAPE / CUSTOM |
| is_system | INTEGER(0/1) | |

**measurements**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT FK→users, INDEX(user_id, date) | |
| param_id | TEXT FK→measurement_params | |
| date | INTEGER | мс UTC |
| value | REAL | |
| note | TEXT? | |

**body_photos** [PRO]
| Поле | Тип |
|---|---|
| id | TEXT PK |
| user_id | TEXT FK→users |
| date | INTEGER |
| angle | TEXT | FRONT / SIDE / BACK |
| local_path | TEXT | |
| remote_url | TEXT? | (после синка) |

### 2.6. Рекорды и вычисляемые данные

**personal_records**
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT FK→users | |
| exercise_id | TEXT FK→exercises, INDEX(user_id, exercise_id, kind) | |
| kind | TEXT | ONE_RM / MAX_WEIGHT / MAX_REPS / VOLUME_SESSION |
| value | REAL | в кг/шт/сек |
| achieved_at | INTEGER | |
| workout_id | TEXT? FK→workouts | |
| set_id | TEXT? | ссылка на подход-источник |

> PR пересчитываются из `sets` при завершении тренировки (а не на лету) — источник истины остаётся в журнале, таблица PR — оптимизация для ленты рекордов и графиков.

### 2.7. Синхронизация [PRO]

**sync_outbox** (локальная очередь исходящих операций)
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | |
| entity_table | TEXT | |
| entity_id | TEXT | |
| op | TEXT | UPSERT / DELETE (soft) |
| payload | TEXT | JSON-снапшот строки |
| created_at | INTEGER | |
| attempts | INTEGER | |
| last_error | TEXT? | |

Политика: Room — SSOT; синк через WorkManager (constraint: сеть), батч-пуш outbox + пулл серверных изменений по `updated_at > last_pulled_at` (LWW по `updated_at`, удаление — `deleted_at`). Идемпотентность гарантируется UUIDv7-ключами.

## 3. Индексы (обязательные)

```sql
CREATE INDEX idx_sets_on_we            ON sets(workout_exercise_id);
CREATE INDEX idx_we_on_workout         ON workout_exercises(workout_id);
CREATE INDEX idx_workouts_user_date    ON workouts(user_id, started_at DESC);
CREATE INDEX idx_prog_ex_day           ON program_exercises(day_id, position);
CREATE INDEX idx_prog_days_prog        ON program_days(program_id, position);
CREATE INDEX idx_meas_user_date        ON measurements(user_id, date);
CREATE INDEX idx_pr_user_ex            ON personal_records(user_id, exercise_id, kind);
CREATE INDEX idx_exercises_name        ON exercises(name_ru, name_en);
```

## 4. Миграции и версионирование

- Room schema v1 — полный объём MVP-таблиц; экспорт схемы JSON в VCS (`schemas/`), миграции обязательны с первого изменения.
- Обратная совместимость: добавление полей — nullable/с дефолтом; переименования — только через `ALTER ... RENAME` + view в переходный период.
- Сид-данные упражнений/мышц/шаблонов поставляются в APK как JSON-ассеты и заливаются транзакцией при первом запуске/обновлении (учитывать `base_exercise_id` для последующих обновлений каталога; правила защиты пользовательского — док. 07 §1.3).

---

## 5. Дополнения v1.1 — под функциональную реплику GymUp (док. 06)

Расширения схемы, фиксирующие микро-механики из док. 06. Включаются в Room schema v1 (не откладывать).

### 5.1. Перечисления

```sql
-- 9 режимов учёта подхода (док. 06 §1.2)
MEASUREMENT_MODE: WEIGHT_REPS | BW_ADDED_REPS | BW_ASSISTED_REPS | REPS_ONLY |
                  PAIRED_UNILATERAL_REPS | PLATES_BASE_REPS | TIME | DISTANCE_TIME | WEIGHT_DISTANCE_TIME
-- тег типа подхода (док. 06 §1.5)
SET_TAG: W (разминочный) | F (подводящий) | N (рабочий) | D (дроп-сет) |
         X (отказной) | RP (отдых-пауза) | P (частичные) | C (читинг)
-- сторона при унилатеральном
SIDE: BOTH | LEFT | RIGHT
-- роль мышцы в упражнении
MUSCLE_ROLE: PRIMARY | SECONDARY | STABILIZER
-- цвет тяжести (вычисляемый; хранится только при ручном override)
SEVERITY: EASY | WORKING | HARD | LIMIT | WARMUP | FEEDER
```

### 5.2. sets — расширение

| Поле (добавляется) | Тип | Описание |
|---|---|---|
| mode | TEXT | MEASUREMENT_MODE подхода (дублирует упражнение, если пользователь переключил на лету) |
| side | TEXT? | SIDE — для PAIRED_UNILATERAL (BOTH/LEFT/RIGHT) |
| reps_left / reps_right | INTEGER? | Повторы Л/П (унилатеральное) |
| added_kg | REAL? | Доп. отягощение (режим 2) |
| assist_kg | REAL? | Противовес (режим 3) |
| bodyweight_snapshot_kg | REAL? | Вес тела на дату тренировки (снапшот для режимов 2/3/4/7) |
| bw_coefficient_pct | REAL? | k % от веса тела (режим 4) или удержания (режим 7) |
| base_machine_kg | REAL? | Базовый вес тренажёра (режим 6, снапшот на подход) |
| plates_json | TEXT? | Конфигурация блинов на сторону (режим 6) |
| per_side_kg | REAL? | Вес одного снаряда (режимы 5/9) |
| working_weight_kg | REAL | **Вычисленный реальный рабочий вес** (формулы док. 06 §1.3) — хранится |
| tonnage_kg | REAL | **Вычисленный тоннаж** (по режиму) — хранится; реплицируется в агрегаты |
| reps_partial | INTEGER? | Частичные повторения (тег P) |
| tag | TEXT | SET_TAG (W/F/N/D/X/RP/P/C) |
| severity_override | TEXT? | SEVERITY — только если пользователь переопределил цвет вручную |
| note | TEXT | **Set Note** — комментарий к подходу (уровень 3б, док. 06 §2) |
| speed_kmh | REAL? | Режим 8 |
| pace_min_per_km | REAL? | Режим 8 |
| incline_pct | REAL? | Режим 8 |
| calories_kcal | REAL? | Режим 8 |
| heart_rate_avg | INTEGER? | Средний пульс (режим 8) |
| rest_sec_used | INTEGER? | Фактический отдых после подхода (аналитика) |

### 5.3. exercises — расширение

| Поле (добавляется) | Тип | Описание |
|---|---|---|
| measurement_mode_default | TEXT | Режим учёта по умолчанию (1 из 9) |
| base_machine_weight_kg | REAL? | Базовый вес тренажёра/саней (режим 6) |
| default_weight_step_kg | REAL | Шаг кнопок +/− по умолчанию (0.25/0.5/1.0/2.0/2.5/5.0) |
| bw_coefficient_default_pct | REAL? | k % от веса тела (режим 4; для статики — режим 7) |
| user_pinned_note | TEXT? | **Pinned Exercise Note** — постоянная шпаргалка (уровень 1, док. 06 §2) |
| is_favorite | INTEGER(0/1) | Избранное |
| is_archived | INTEGER(0/1) | Архивация (скрыть из поиска, история сохраняется) |
| merged_into_id | TEXT? FK→exercises | При merge дублей — ссылка на выжившее упражнение |
| user_modified | INTEGER | Битовая маска изменённых пользователем полей (защита от затирания сид-миграцией, док. 07 §1.3) |

Новая таблица **exercise_photos** (фото тренажёра из зала):

| Поле | Тип |
|---|---|
| id | TEXT PK |
| exercise_id | TEXT FK→exercises, INDEX |
| local_path | TEXT |
| sort_order | INTEGER |
| created_at | INTEGER |

### 5.4. exercise_muscles — расширение

| Поле (добавляется) | Тип |
|---|---|
| role | TEXT | MUSCLE_ROLE (PRIMARY/SECONDARY/STABILIZER) — вместо неявной семантики `involvement` |

### 5.5. program_days / program_exercises — расширение

| Таблица | Поле | Тип | Описание |
|---|---|---|---|
| program_days | day_type | TEXT | REGULAR / SUPERSET / TRISET / GIANT / CIRCUIT |
| program_days | rounds_count | INTEGER? | Число раундов (круговая) |
| program_days | rest_small_sec | INTEGER? | Малый таймер (переход внутри блока/раунда) |
| program_days | rest_big_sec | INTEGER? | Большой таймер (после блока/раунда) |
| program_exercises | label | TEXT? | Метка A1/A2/A3 в блоке |
| program_exercises | autofill_mode | TEXT? | Переопределение режима автоподстановки (A/B/C/D, док. 06 §1.4) |

### 5.6. workouts — расширение

| Поле (добавляется) | Тип | Описание |
|---|---|---|
| status | TEXT | + значение **PLANNED** (запланированная тренировка, док. 06 §4.2) |
| planned_date | INTEGER? | Дата запланированной тренировки |
| feeling_rating | INTEGER? | Самочувствие 1–5 (уровень 4 заметок) |
| energy_rating | INTEGER? | Энергия 1–5 |
| statics_tonnage_kg | REAL? | Отдельная строка «статика» в итогах (кг·сек, режим 7) |

### 5.7. personal_records — расширение

| Поле (добавляется) | Тип |
|---|---|
| kind | + MAX_TIME (статика), MAX_DISTANCE (кардио), BEST_PACE, BEST_KG_PER_M (прогулка фермера) |

### 5.8. app_meta — новая таблица

| Поле | Тип | Описание |
|---|---|---|
| key | TEXT PK | 'content_version', 'last_backup_at', … |
| value | TEXT | |

### 5.9. Индексы — дополнение

```sql
CREATE INDEX idx_sets_on_workout_user_mode ON sets(mode);
CREATE INDEX idx_exercises_favorite        ON exercises(is_favorite, is_archived);
CREATE INDEX idx_exphotos_exercise         ON exercise_photos(exercise_id);
CREATE INDEX idx_workouts_planned          ON workouts(status, planned_date);
```
