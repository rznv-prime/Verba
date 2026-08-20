# Verba — дизайн-документ

Приложение для запоминания иностранных слов с системой "комнат" учитель-ученик.

## 1. Стек

**Frontend (мобильный, iOS + Android)**
- React Native + Expo (managed workflow, с возможностью prebuild в bare при необходимости кастомных нативных модулей)
- TypeScript
- Expo Router — файловая маршрутизация
- Zustand — клиентский стейт
- TanStack Query — серверный стейт / кэш запросов
- React Hook Form + Zod — формы и валидация
- NativeWind — стили (Tailwind-синтаксис)
- react-native-reanimated + react-native-gesture-handler — анимации/жесты
- react-native-qrcode-svg — рендер QR-кода приглашения (учитель)
- expo-camera — сканирование QR-кода (ученик)

**Backend**
- Supabase: Postgres + Auth + Realtime + Storage + Edge Functions (Deno)
- pgvector extension — семантическое сравнение (грейдинг открытых ответов, похожие предложения)
- Row Level Security — вся авторизация ролей (учитель/ученик) на уровне БД

**Платежи**
- RevenueCat поверх App Store / Google Play IAP — вебхуком обновляет `profiles.subscription_tier` в Supabase. Свой биллинг не пишем — обязателен IAP для подписок в мобильных сторах.

**Контент**
- Free Dictionary API — базовые определения, транскрипция
- Datamuse API — простые синонимы
- Tatoeba API — общие примеры предложений
- LLM (Claude/GPT) — мнемоники, confusable-группы, тэги, локализованные примеры, грейдинг открытых ответов, персональные подсказки

**Аналитика/мониторинг**
- Sentry (`@sentry/react-native`) — краш-репорты и JS-ошибки прод, сорсмапы через EAS Build

**Дебаг**
- React Native DevTools (встроен, `j` в Metro) — брейкпоинты, Console, Network
- React DevTools — дерево компонентов
- LogBox — оверлей ошибок в рантайме
- Reactotron — опционально, для сети/state при bare workflow
- Xcode Console / `adb logcat` — нативные краши
- Sentry — прод-краши с сорсмапами

## 2. Структура репозитория (монорепо)

```
verba/
  apps/
    mobile/              # Expo RN приложение
  supabase/
    migrations/
    functions/
      generate-content/  # батч-генерация контента через LLM (не публичный)
      grade-answer/       # грейдинг открытых ответов (публичный, gated подпиской)
      get-hint/            # персональная подсказка (публичный, gated подпиской)
  packages/
    shared-types/          # общие TS-типы (генерируются из схемы Supabase)
```

Инструмент — pnpm workspaces. Turborepo подключить позже, если пакетов станет больше.

## 3. Роли и модель данных (черновая схема)

```
profiles        (id, role: 'teacher' | 'student', name, subscription_tier)
rooms           (id, teacher_id, name, invite_code)
room_members    (room_id, student_id, joined_at)
plans           (id, room_id, title, due_date)
plan_words      (plan_id, word_id)

words                (id, foreign_lang, translation, transcription, etymology)
word_content         (word_id, mnemonics, tags[], region, source)
confusable_groups    (id, word_ids[])
example_sentences    (id, word_id, sentence, blank_position, source, region)
synonym_sets         (id, word_ids[], sentences[])   -- "4 синонима → 4 предложения"

user_words       (user_id, word_id, ignored: bool)
progress         (student_id, word_id, interval, ease_factor, next_review_at,
                   correct_count, wrong_count, last_result)
```

RLS: учитель видит `rooms`/`progress` только своих комнат; ученик видит только свои `progress` и `plans` комнат, в которых состоит.

## 4. Присоединение к комнате

- `rooms.invite_code` — короткий уникальный код
- QR = визуализация deep link `verba://join/{invite_code}` (universal link для случая без установленного приложения)
- Вступление — через RPC-функцию (проверка существования комнаты/лимитов), не прямой INSERT с фронта

## 5. Live-статистика

- Supabase Realtime, подписка на `postgres_changes` таблицы `progress`, фильтр по участникам комнаты
- События мержатся в локальный стейт (Zustand / TanStack Query cache update), без полного рефетча
- Realtime подчиняется RLS — политика SELECT на `progress` должна разрешать учителю читать прогресс учеников своих комнат
- Тяжёлые агрегаты (% выполнения плана) — дебounсить пересчёт на фронте

## 6. Контент: стратегия free / premium

Разделение не "API vs LLM", а **закэшировано в базе (разовая стоимость) vs генерируется live (стоимость на запрос)**.

- **Бутстрап-контент** (генерируется LLM батчем один раз, лежит в `word_content`/`confusable_groups`/`synonym_sets`) — доступен всем, в том числе free-тиру, т.к. стоимость не растёт с числом пользователей
- **Live LLM-вызовы** (грейдинг открытых ответов, персональная подсказка при застревании, свежие примеры из новостей под регион юзера) — gated подпиской, стоимость на каждый запрос
- Edge Function `grade-answer` / `get-hint` проверяют `profiles.subscription_tier` перед вызовом LLM
- Модель: Haiku для грейдинга/подсказок (дёшево, низкая задержка), Sonnet для бутстрап-генерации (разовая стоимость, важно качество)

## 7. Фичи (сведено по типу реализации)

**Обычные CRUD/Postgres-запросы, без доп. компонентов:**
- Флешкарточки (self-paced)
- Ответ да/нет или шкала "насколько легко"
- Множественный выбор с ошибочными вариантами (дистракторы из своего словаря пользователя — не рандом)
- Отметка "не хочу учить это слово"
- Настраиваемые тесты (например отключить картинку-подсказку)
- Self-assessed сложность / "решать при следующей встрече со словом"
- Наглядный список слов, повторённых сегодня
- Статистика (агрегации по `progress`)
- Детект "застревания" на слове — по истории ошибок в `progress`, обычная SQL-логика, ML не нужен (сама подсказка — уже live LLM-вызов, см. п.6)

**Контентные фичи (бутстрап LLM + free API, доступны всем):**
- Синонимы, объяснение+примеры при ошибке
- Confusable-группы (though/tough/thought)
- Ассоциации/мнемоники
- Тэги (сленг/официальное/устаревшее)
- Предложения с пропущенным словом
- Происхождение слова (этимология)
- Warианты слова с опечатками (дистракторы на написание)
- 4 синонима → 4 предложения (разбор широких/узких значений)
- Упражнение "слово + несколько предложений, выбрать все подходящие"

**Live LLM (premium):**
- Примеры из новостей/книг под страну пользователя
- Альтернативные правильные ответы на открытых вопросах (грейдинг)
- Перефразирование с использованием фразового глагола
- Персональная подсказка при застревании на слове

## 8. Открытые вопросы / решения на потом
- Алгоритм интервального повторения: SM-2 или FSRS — не выбран
- Лимиты live-LLM вызовов на юзера/день (защита от злоупотребления даже для premium)
- Источник "новостей под страну пользователя" — News API + LLM-подбор релевантного примера, требует уточнения
