# <nickname>.github.io

Сайт на GitHub Pages с двумя демо подключения к БД:

- `index.html` + `supabase.js` — Supabase: insert в таблицу `users`, select со списком и realtime через `postgres_changes`.
- `firebase.html` + `firebase.js` — Firebase Firestore: то же самое, realtime через `onSnapshot`.

## Что вставить перед пушем

1. В `supabase.js`: `SUPABASE_KEY` — publishable key из панели Supabase (Settings → API Keys).
2. В `firebase.js`: `firebaseConfig` — конфиг приложения из консоли Firebase.

## Настройка Supabase

- Таблица `users` с колонками `username text`, `password text` (+ `id bigint` PK авто).
- Включить RLS и политики (для демо с anon-ключом): allow `select` и `insert` для `anon`.
- Для realtime: `alter table users replica identity full;` (чтобы changes приходили по всем событиям).

## Настройка Firebase

- Создать проект, включить Firestore, собрать web-приложение и скопировать конфиг в `firebase.js`.
- Правила Firestore для демо: allow read/write if true (в тестовом режиме).

## Роли и удаление

Удаление строк доступно пользователям с ролью admin. Роль хранится отдельно:

- **Supabase**: таблица `admins` с колонкой `email`. Выполни в SQL-редакторе:

```sql
create table if not exists admins (
  email text primary key
);
insert into admins (email) values ('admin@example.com') on conflict do nothing;

alter table admins enable row level security;
drop policy if exists "read admins" on admins;
create policy "read admins" on admins for select using (true);

-- удалять из users сможет вошедший пользователь (роль проверяется на клиенте)
drop policy if exists "authenticated delete users" on users;
create policy "authenticated delete users" on users
  for delete using (auth.role() = 'authenticated');
```

- **Firebase**: коллекция `admins`, документ с id = email пользователя.

## OAuth-провайдеры (GitHub / Google / Apple)

Кнопки есть на обеих страницах. Чтобы они заработали, провайдеры нужно включить в консолях.

### Firebase
Authentication → Sign-in method:
- **GitHub**: включить, затем создать OAuth App на github.com/settings/developers,
  callback URL взять в консоли Firebase (показывается при включении провайдера),
  вписать Client ID и Client Secret.
- **Google**: включить, затем создать OAuth-клиент в Google Cloud Console
  (APIs & Services → Credentials → Create credentials → OAuth client ID).
- **Apple**: включить, нужен Apple Developer-аккаунт (Service ID); без аккаунта
  провайдер не настроить — кнопка покажет ошибку.

### Supabase
Auth → Providers: включить GitHub / Google / Apple, вписать Client ID и Secret.
Redirect URL для callbacks: `https://<project-ref>.supabase.co/auth/v1/callback`.
