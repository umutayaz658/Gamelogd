import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Gamepad2 } from 'lucide-react-native';
import * as Linking from 'expo-linking';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import OAuthWebViewModal from '@/components/settings/OAuthWebViewModal';

// Matches backend's MOBILE_OAUTH_REDIRECT (backend/api/views.py) — the Steam/Xbox OAuth
// callbacks redirect here once the flow completes. This never needs to be a real,
// OS-registered deep link: an external browser (Custom Tabs/openAuthSessionAsync) was
// tried first and didn't work under Expo Go on Android — it opened as a fully separate
// task from the app, so the backend's redirect here had no running app to reliably hand
// back to (confirmed by the user: closing that browser tab landed on Expo Go's generic
// project screen, not this app, and the recent-apps switcher showed three unrelated
// cards instead of one, unlike how e.g. Instagram keeps an opened link inside its own
// app). The in-app WebView below is a part of this screen's own view tree instead, so
// there's no separate task/app for the redirect to need to find its way back from.
const MOBILE_OAUTH_RETURN_URL = 'gamelogd://settings/connected';

type Platform = 'steam' | 'xbox';

// Port of settings/page.tsx's "Connected Accounts" tab. Web's `connected_accounts`
// default state also lists psn/twitch/epic/gog/ea, but nothing in that page ever
// renders a card or button for them (only steam/xbox are mapped to JSX) — they're
// dead state, same category as web's dead `accentColor`. Nothing to port for those.
export default function SettingsConnectedScreen() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const bottomInset = useBottomInset();

  const [connecting, setConnecting] = useState<Platform | null>(null);
  const [oauth, setOauth] = useState<{ platform: Platform; url: string } | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<Platform | null>(null);
  const [steamSyncMessage, setSteamSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!user) return null;

  const refreshUser = async () => {
    const { data } = await api.get('/users/me/');
    updateUser(data);
  };

  const handleConnect = async (platform: Platform) => {
    setConnecting(platform);
    try {
      const { data } = await api.get(`/users/${platform}_auth_url/`, { params: { mobile: '1' } });
      setOauth({ platform, url: data.url });
    } catch {
      toast.error(platform === 'steam' ? strings.errorSteamConnect : strings.errorXboxConnect);
    } finally {
      setConnecting(null);
    }
  };

  const handleOAuthRedirect = async (redirectUrl: string) => {
    const platform = oauth?.platform;
    setOauth(null);
    if (!platform) return;

    const { queryParams } = Linking.parse(redirectUrl);
    const sync = queryParams?.sync;
    if (sync === `${platform}_success`) {
      await refreshUser();
      if (platform === 'steam') {
        setSteamSyncMessage({ type: 'success', text: strings.steamSuccess });
      } else {
        toast.success(strings.xboxSuccess);
      }
    } else if (sync === 'error') {
      if (platform === 'steam') {
        setSteamSyncMessage({ type: 'error', text: strings.connectionFailed });
      } else {
        toast.error(strings.connectionFailed);
      }
    }
  };

  const handleDisconnect = async () => {
    const platform = disconnectTarget;
    if (!platform) return;
    try {
      await api.post(`/users/disconnect_${platform}/`);
      if (platform === 'steam') setSteamSyncMessage(null);
      await refreshUser();
    } catch {
      toast.error(platform === 'steam' ? strings.errorSteamDisconnect : strings.errorXboxDisconnect);
    }
  };

  const platforms: {
    id: Platform;
    name: string;
    color: string;
    connected: boolean;
    connUsername?: string | null;
    description: string;
  }[] = [
    {
      id: 'steam',
      name: 'Steam',
      color: '#60a5fa',
      connected: !!user.steam_id,
      connUsername: user.steam_id,
      description: strings.steamDesc,
    },
    {
      id: 'xbox',
      name: 'Xbox Live',
      color: '#22c55e',
      connected: !!user.xbox_gamertag,
      connUsername: user.xbox_gamertag,
      description: strings.xboxDesc,
    },
  ];

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.connectedAccounts} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 24 }}
      >
        <Text className="text-zinc-400">{strings.connectedAccountsDesc}</Text>

        <View className="gap-4">
          {platforms.map((platform) => (
            <View key={platform.id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1 flex-row items-center gap-4">
                  <View className="rounded-lg bg-zinc-900 p-2">
                    <Gamepad2 size={24} color={platform.color} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-bold text-white">{platform.name}</Text>
                    <Text className="text-sm text-zinc-500" numberOfLines={1}>
                      {platform.connected
                        ? strings.connectedWithUser.replace('{username}', platform.connUsername ?? '')
                        : platform.description}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => (platform.connected ? setDisconnectTarget(platform.id) : handleConnect(platform.id))}
                  disabled={connecting === platform.id}
                  className={`flex-row items-center gap-2 rounded-lg px-4 py-2 disabled:opacity-50 ${
                    platform.connected ? 'border border-zinc-800 bg-zinc-900' : 'bg-emerald-600'
                  }`}
                >
                  {connecting === platform.id && <ActivityIndicator size="small" color="#ffffff" />}
                  <Text className={`text-sm font-medium ${platform.connected ? 'text-zinc-400' : 'text-white'}`}>
                    {platform.connected ? strings.disconnect : strings.connect}
                  </Text>
                </Pressable>
              </View>

              {platform.id === 'steam' && steamSyncMessage && (
                <View
                  className={`mt-3 rounded-lg border p-3 ${
                    steamSyncMessage.type === 'success'
                      ? 'border-emerald-500/20 bg-emerald-500/10'
                      : 'border-red-500/20 bg-red-500/10'
                  }`}
                >
                  <Text
                    className={`text-sm font-medium ${
                      steamSyncMessage.type === 'success' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {steamSyncMessage.text}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>

      <OAuthWebViewModal
        visible={!!oauth}
        url={oauth?.url ?? null}
        returnUrlPrefix={MOBILE_OAUTH_RETURN_URL}
        onRedirect={handleOAuthRedirect}
        onClose={() => setOauth(null)}
      />

      <ConfirmDialog
        visible={disconnectTarget !== null}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={handleDisconnect}
        title={disconnectTarget === 'steam' ? strings.disconnectSteamTitle : strings.disconnectXboxTitle}
        message={disconnectTarget === 'steam' ? strings.disconnectSteamMsg : strings.disconnectXboxMsg}
        confirmText={strings.disconnect}
        isDanger
      />
    </View>
  );
}
