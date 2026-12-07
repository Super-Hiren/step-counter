export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'error';
  }
}

export async function showAppNotification(title, options) {
  if (!notificationsSupported()) return { shown: false, reason: 'unsupported' };
  if (window.Notification.permission !== 'granted') return { shown: false, reason: 'permission' };

  const notificationOptions = {
    ...options,
    icon: new URL('icons/icon-192.png', window.location.href).href,
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration?.showNotification) {
      await registration.showNotification(title, notificationOptions);
      return { shown: true };
    }
  } catch (error) {
    console.error('Service worker notification failed:', error);
  }

  try {
    new window.Notification(title, notificationOptions);
    return { shown: true };
  } catch (error) {
    console.error('Notification could not be displayed:', error);
    return { shown: false, reason: 'display' };
  }
}
