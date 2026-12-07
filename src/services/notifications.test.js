import assert from 'node:assert/strict';
import test from 'node:test';
import { notificationsSupported, requestNotificationPermission, showAppNotification } from './notifications.js';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function setGlobal(name, value) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

function restoreGlobal(name, descriptor) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else delete globalThis[name];
}

test.after(() => {
  restoreGlobal('window', originalWindow);
  restoreGlobal('navigator', originalNavigator);
});

test('reports unsupported notifications and returns each browser permission result', async () => {
  setGlobal('window', undefined);
  assert.equal(notificationsSupported(), false);
  assert.equal(await requestNotificationPermission(), 'unsupported');

  for (const permission of ['granted', 'denied', 'default']) {
    setGlobal('window', { Notification: { requestPermission: async () => permission } });
    assert.equal(await requestNotificationPermission(), permission);
  }
});

test('uses service worker notifications and refuses display without permission', async () => {
  let shown;
  setGlobal('window', { Notification: { permission: 'granted' }, location: { href: 'https://stride.example/' } });
  setGlobal('navigator', {
    serviceWorker: {
      getRegistration: async () => ({
        showNotification: async (title, options) => { shown = { title, options }; },
      }),
    },
  });

  assert.deepEqual(await showAppNotification('Goal reached', { body: 'Great work' }), { shown: true });
  assert.equal(shown.title, 'Goal reached');
  assert.equal(shown.options.body, 'Great work');
  assert.equal(shown.options.icon, 'https://stride.example/icons/icon-192.png');

  window.Notification.permission = 'denied';
  assert.deepEqual(await showAppNotification('Goal reached', {}), { shown: false, reason: 'permission' });
});
