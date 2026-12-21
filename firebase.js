// Конфиг берётся из firebase-config.js (подключён в firebase.html до этого скрипта)

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// VAPID key из консоли Firebase (Cloud Messaging → Web Push certificates)
const VAPID_KEY =
  'BBOYxBfiOCcTfVbG3XR2VzIbSgBctnN8O_wtSEcqHdBaOuWuZ8GMiLl01DUSbEO91w3WPu_OdtEA8zrIA8icHcc';

let sortCol = 'username';
let sortAsc = true;
let isAdmin = false;
let lastSnap = null;
let pushRegistration = null;
let pushToken = null;

// ================= СТАТУС АВТОРИЗАЦИИ + РОЛЬ =================
auth.onAuthStateChanged(async (user) => {
  const box = document.getElementById('authStatus');
  if (!user) {
    box.textContent = 'Не авторизован';
    isAdmin = false;
  } else {
    box.textContent = 'Вы вошли: ' + (user.displayName || user.email);
    // роль admin: в коллекции admins есть документ с id = email
    const adm = await db.collection('admins').doc(user.email).get();
    isAdmin = adm.exists;
    // на вебе в compat SDK нет топиков — сервер шлёт пуши админам напрямую
    // по токенам из push_tokens, поэтому здесь ничего подписывать не нужно
    // код устройства сохраняем в БД после авторизации (google/git/email)
    if (pushRegistration) {
      pushToken = await messaging.getToken({
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: pushRegistration,
      });
      document.getElementById('pushToken').textContent = pushToken || '—';
      await savePushToken();
    }
  }
  renderSnap(lastSnap);
});

// ================= СОХРАНЕНИЕ ТОКЕНА В БД =================
async function savePushToken() {
  const user = auth.currentUser;
  if (!pushToken || !user) return;
  try {
    await db
      .collection('push_tokens')
      .doc(user.email || pushToken)
      .set({
        token: pushToken,
        email: user.email || null,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
  } catch (e) {
    console.error('Не сохранил токен:', e.message);
  }
}

document.getElementById('btnSignOut').addEventListener('click', () => {
  auth.signOut();
});

// ================= АВТОРИЗАЦИЯ (SIGN IN / SIGN UP) =================
async function signIn() {
  const out = document.getElementById('authResult');
  out.textContent = 'Вхожу…';
  try {
    await auth.signInWithEmailAndPassword(
      document.getElementById('authEmail').value.trim(),
      document.getElementById('authPassword').value
    );
    out.textContent = 'Вход выполнен!';
  } catch (e) {
    out.textContent = 'Ошибка: ' + e.message;
  }
}

async function signUp() {
  const out = document.getElementById('authResult');
  out.textContent = 'Регистрирую…';
  try {
    await auth.createUserWithEmailAndPassword(
      document.getElementById('authEmail').value.trim(),
      document.getElementById('authPassword').value
    );
    // событие для пуша админу: серверный воркфлоу его подхватит
    await db.collection('signup_events').add({
      email: document.getElementById('authEmail').value.trim(),
      source: 'web',
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    out.textContent = 'Регистрация прошла!';
  } catch (e) {
    out.textContent = 'Ошибка: ' + e.message;
  }
}

document.getElementById('btnSignIn').addEventListener('click', signIn);
document.getElementById('btnSignUp').addEventListener('click', signUp);

// ================= OAUTH-ПРОВАЙДЕРЫ (github / google / apple) =================
function oauthPopup(name, provider) {
  const out = document.getElementById('oauthResult');
  out.textContent = 'Открываю ' + name + '…';
  auth
    .signInWithPopup(provider)
    .then(() => {
      out.textContent = name + ': вход выполнен!';
    })
    .catch((e) => {
      out.textContent = 'Ошибка: ' + e.message;
    });
}

document
  .getElementById('btnGithub')
  .addEventListener('click', () =>
    oauthPopup('GitHub', new firebase.auth.GithubAuthProvider())
  );
document
  .getElementById('btnGoogle')
  .addEventListener('click', () =>
    oauthPopup('Google', new firebase.auth.GoogleAuthProvider())
  );
document
  .getElementById('btnApple')
  .addEventListener('click', () =>
    oauthPopup('Apple', new firebase.auth.OAuthProvider('apple.com'))
  );

// ================= РЕГИСТРАЦИЯ В КОЛЛЕКЦИЮ users (ADD) =================
async function register() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const out = document.getElementById('regResult');

  if (!username || !password) {
    out.textContent = 'Заполни оба поля (username и password).';
    return;
  }

  out.textContent = 'Отправляю…';
  try {
    await db.collection('users').add({ username, password });
    out.textContent = 'Готово, добавлено: ' + username;
    document.getElementById('username').value = '';
    document.getElementById('password').value = '';
  } catch (e) {
    out.textContent = 'Ошибка: ' + e.message;
  }
}

// ================= PUSH-УВЕДОМЛЕНИЯ (WEB, FCM) =================
const messaging = firebase.messaging();

async function enablePush() {
  const out = document.getElementById('pushResult');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    out.textContent = 'Разрешение на уведомления не выдано';
    return;
  }
  const registration = await navigator.serviceWorker.register(
    'firebase-messaging-sw.js'
  );
  pushRegistration = registration;
  pushToken = await messaging.getToken({
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  document.getElementById('pushToken').textContent = pushToken || '—';
  await savePushToken();
  out.textContent = 'Пуши включены, токен сохранён';
}

document.getElementById('btnPush').addEventListener('click', enablePush);

// пуш при открытой странице: показываем уведомление сами (SDK не показывает)
messaging.onMessage(async (payload) => {
  const out = document.getElementById('pushResult');
  out.textContent =
    'Входящее сообщение: ' +
    (payload.notification?.title ||
      payload.notification?.body ||
      JSON.stringify(payload));
  const title = payload.notification?.title || 'Push';
  const body = payload.notification?.body || '';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body });
    } else {
      new Notification(title, { body });
    }
  } catch (e) {
    console.error('notification:', e.message);
  }
});

document.getElementById('btnReg').addEventListener('click', register);

// ================= СПИСОК: СОРТИРОВКА + РЕНДЕР + УДАЛЕНИЕ =================
function renderSnap(snap) {
  lastSnap = snap;
  const el = document.getElementById('usersList');
  el.innerHTML = '';
  if (!snap || snap.empty) {
    el.textContent = 'Пользователей пока нет';
    return;
  }
  const docs = [...snap.docs].sort((a, b) => {
    const va = a.data()[sortCol];
    const vb = b.data()[sortCol];
    let cmp;
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = va - vb;
    } else {
      cmp = String(va ?? '').localeCompare(String(vb ?? ''));
    }
    return sortAsc ? cmp : -cmp;
  });
  docs.forEach((doc) => {
    const r = doc.data();
    const div = document.createElement('div');
    div.className = 'user-row';
    div.textContent = 'Имя: ' + (r.username || '') + ' — пароль: ' + (r.password || '');
    if (isAdmin) {
      const btn = document.createElement('button');
      btn.className = 'del';
      btn.textContent = 'Удалить';
      btn.addEventListener('click', () => {
        db.collection('users').doc(doc.id).delete();
      });
      div.appendChild(btn);
    }
    el.appendChild(div);
  });
}

document.getElementById('sortCol').addEventListener('change', (e) => {
  sortCol = e.target.value;
  renderSnap(lastSnap);
});

document.getElementById('sortDir').addEventListener('click', (e) => {
  sortAsc = !sortAsc;
  e.target.textContent = sortAsc ? '↑ по возрастанию' : '↓ по убыванию';
  renderSnap(lastSnap);
});

// ================= REALTIME: onSnapshot следит за коллекцией users =================
db.collection('users').onSnapshot(renderSnap, (err) => {
  document.getElementById('usersList').textContent = 'Ошибка: ' + err.message;
});
