import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import api from './api';

// Runs once on import (this module is imported by AuthContext, mounted at the app
// root) — shows a banner + adds to the notification list when a push arrives while the
// app is foregrounded, instead of staying silent (expo-notifications' own default).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Expo Go (SDK 53+) no longer supports remote push notifications on Android, and iOS
// support there is likewise unreliable — this infrastructure only actually delivers a
// push once the app is a standalone/dev-client build (EAS), which is still an open
// administrative task (see the Faz 7 plan's Grup G). Every call here fails silently
// (console.warn, never throws) precisely so that gap can't break login/logout in the
// meantime, in whatever environment this happens to run.
async function getExpoPushToken(allowPrompt: boolean): Promise<string | null> {
  if (!Device.isDevice) return null;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted' && allowPrompt) {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('No EAS projectId configured — skipping push token registration.');
      return null;
    }

    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (error) {
    console.warn('Failed to get Expo push token:', error);
    return null;
  }
}

// Called after login and on app start while already authenticated — safe to call
// repeatedly, the backend just upserts the same token each time.
export async function registerPushToken(): Promise<void> {
  const token = await getExpoPushToken(true);
  if (!token) return;
  try {
    await api.post('/users/register-push-token/', { token });
  } catch (error) {
    console.warn('Failed to register push token:', error);
  }
}

// Called on logout — re-derives the same token value (deterministic for this device +
// EAS project) rather than caching it from registration, since the backend only needs
// the token string itself to find and delete the row. Never prompts for permission here
// (`allowPrompt: false`) — if permission was never granted, no token could have been
// registered either, so there's nothing to unregister; prompting anyway would pop a native
// "Allow Notifications?" dialog as a surprising side effect of logging out.
export async function unregisterPushToken(): Promise<void> {
  const token = await getExpoPushToken(false);
  if (!token) return;
  try {
    await api.post('/users/unregister-push-token/', { token });
  } catch (error) {
    console.warn('Failed to unregister push token:', error);
  }
}

// For the Settings > Notifications permission-status row — reflects the OS permission
// without prompting (getPermissionsAsync never shows a system dialog on its own; only
// requestPermissionsAsync, called from registerPushToken above, does that).
export async function getPushPermissionStatus(): Promise<Notifications.PermissionStatus | 'unsupported'> {
  if (!Device.isDevice) return 'unsupported';
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status;
  } catch {
    return 'unsupported';
  }
}
