-- Выполни это в Supabase: SQL Editor → New query → Run.
-- Таблицы users и admins + RLS-политики для демо на сайте и в приложении.

-- Таблица пользователей для демо (веб-страницы и приложение)
create table if not exists users (
  id bigint generated always as identity primary key,
  username text not null,
  password text not null
);

alter table users enable row level security;

-- для демо с publishable/anon ключа: чтение и запись открыты
drop policy if exists "allow read users" on users;
create policy "allow read users" on users for select using (true);
drop policy if exists "allow insert users" on users;
create policy "allow insert users" on users for insert with check (true);

-- удаление разрешаем вошедшим (роль admin проверяется на клиенте)
drop policy if exists "authenticated delete users" on users;
create policy "authenticated delete users" on users
  for delete using (auth.role() = 'authenticated');

-- realtime: добавляем таблицу в публикацию и полные записи в изменениях
alter publication supabase_realtime add table users;
alter table users replica identity full;

-- Таблица ролей: email администратора (включает кнопку удаления для этой роли)
create table if not exists admins (
  email text primary key
);
insert into admins (email) values ('admin@example.com') on conflict do nothing;

alter table admins enable row level security;
drop policy if exists "read admins" on admins;
create policy "read admins" on admins for select using (true);
