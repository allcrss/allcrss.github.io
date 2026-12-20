// Настройки Supabase: Project URL и publishable key (панель проекта → Settings → API)
const SUPABASE_URL = 'https://undldkhhxrnzfbtfshij.supabase.co';
const SUPABASE_KEY = 'sb_publishable_3HCBN82sw-hD6STJJqldIQ_ZVxPTWnP';

const supa = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let sortCol = 'id';
let sortAsc = true;
let isAdmin = false;
let lastRows = [];

// ================= СТАТУС АВТОРИЗАЦИИ + РОЛЬ =================
async function refreshAuthStatus() {
  const box = document.getElementById('authStatus');
  const { data } = await supa.auth.getSession();
  const user = data?.session?.user;
  if (!user) {
    box.textContent = 'Не авторизован';
    isAdmin = false;
    return;
  }
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.user_name ||
    user.email;
  box.textContent = 'Вы вошли: ' + name;

  // роль admin: email есть в таблице admins
  const { data: adm } = await supa
    .from('admins')
    .select('email')
    .eq('email', user.email || '')
    .maybeSingle();
  isAdmin = !!adm;
}

document.getElementById('btnSignOut').addEventListener('click', async () => {
  await supa.auth.signOut();
  await refreshAuthStatus();
  renderUsers(lastRows);
});

// ================= АВТОРИЗАЦИЯ (SIGN IN / SIGN UP) =================
async function signIn() {
  const out = document.getElementById('authResult');
  out.textContent = 'Вхожу…';
  const { error } = await supa.auth.signInWithPassword({
    email: document.getElementById('authEmail').value.trim(),
    password: document.getElementById('authPassword').value,
  });
  out.textContent = error ? 'Ошибка: ' + error.message : 'Вход выполнен!';
  if (!error) {
    await refreshAuthStatus();
    renderUsers(lastRows);
  }
}

async function signUp() {
  const out = document.getElementById('authResult');
  out.textContent = 'Регистрирую…';
  const { error } = await supa.auth.signUp({
    email: document.getElementById('authEmail').value.trim(),
    password: document.getElementById('authPassword').value,
  });
  out.textContent = error
    ? 'Ошибка: ' + error.message
    : 'Регистрация прошла (если включено подтверждение — проверь почту).';
  if (!error) await refreshAuthStatus();
}

document.getElementById('btnSignIn').addEventListener('click', signIn);
document.getElementById('btnSignUp').addEventListener('click', signUp);

// ================= OAUTH-ПРОВАЙДЕРЫ (github / google / apple) =================
async function oauth(provider) {
  const out = document.getElementById('oauthResult');
  out.textContent = 'Редирект на ' + provider + '…';
  const { error } = await supa.auth.signInWithOAuth({ provider });
  if (error) out.textContent = 'Ошибка: ' + error.message;
}

document
  .getElementById('btnGithub')
  .addEventListener('click', () => oauth('github'));
document
  .getElementById('btnGoogle')
  .addEventListener('click', () => oauth('google'));
document
  .getElementById('btnApple')
  .addEventListener('click', () => oauth('apple'));

// ================= РЕГИСТРАЦИЯ В ТАБЛИЦУ users (INSERT) =================
async function register() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const out = document.getElementById('regResult');

  if (!username || !password) {
    out.textContent = 'Заполни оба поля (username и password).';
    return;
  }

  out.textContent = 'Отправляю…';
  const { error } = await supa.from('users').insert([{ username, password }]);

  if (error) {
    out.textContent = 'Ошибка Supabase: ' + error.message;
    return;
  }
  out.textContent = 'Готово, добавлено: ' + username;
  document.getElementById('username').value = '';
  document.getElementById('password').value = '';
}

document.getElementById('btnReg').addEventListener('click', register);

// ================= СПИСОК: СОРТИРОВКА + РЕНДЕР + УДАЛЕНИЕ =================
function renderUsers(rows) {
  lastRows = rows || [];
  const el = document.getElementById('usersList');
  el.innerHTML = '';
  if (lastRows.length === 0) {
    el.textContent = 'Пользователей пока нет';
    return;
  }
  const sorted = [...lastRows].sort((a, b) => {
    const va = a[sortCol];
    const vb = b[sortCol];
    let cmp;
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = va - vb;
    } else {
      cmp = String(va ?? '').localeCompare(String(vb ?? ''));
    }
    return sortAsc ? cmp : -cmp;
  });
  sorted.forEach((r) => {
    const div = document.createElement('div');
    div.className = 'user-row';
    div.textContent = 'Имя: ' + r.username + ' — пароль: ' + r.password;
    if (isAdmin) {
      const btn = document.createElement('button');
      btn.className = 'del';
      btn.textContent = 'Удалить';
      btn.addEventListener('click', async () => {
        const { error } = await supa.from('users').delete().eq('id', r.id);
        if (error) alert('Ошибка: ' + error.message);
        loadUsers();
      });
      div.appendChild(btn);
    }
    el.appendChild(div);
  });
}

async function loadUsers() {
  const el = document.getElementById('usersList');
  const { data, error } = await supa.from('users').select('*').order('id');
  if (error) {
    el.textContent = 'Ошибка Supabase: ' + error.message;
    return;
  }
  renderUsers(data);
}

document.getElementById('sortCol').addEventListener('change', (e) => {
  sortCol = e.target.value;
  renderUsers(lastRows);
});

document.getElementById('sortDir').addEventListener('click', (e) => {
  sortAsc = !sortAsc;
  e.target.textContent = sortAsc ? '↑ по возрастанию' : '↓ по убыванию';
  renderUsers(lastRows);
});

// ================= REALTIME: следим за изменениями таблицы users =================
supa
  .channel('users-changes')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () =>
    loadUsers()
  )
  .subscribe();

supa.auth.onAuthStateChange(() => {
  refreshAuthStatus().then(() => renderUsers(lastRows));
});

refreshAuthStatus();
loadUsers();
