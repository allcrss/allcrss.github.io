// Service worker для FCM: показывает пуши, когда страница закрыта
importScripts('firebase-config.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload.notification && payload.notification.title) || 'Push';
  const body = (payload.notification && payload.notification.body) || '';
  self.registration.showNotification(title, { body });
});
