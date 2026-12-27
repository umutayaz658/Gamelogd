import { useEffect, useRef } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { X } from 'lucide-react-native';
import { WebView, WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

interface OAuthWebViewModalProps {
  visible: boolean;
  url: string | null;
  /** Any navigation attempt starting with this is the OAuth callback's final redirect
   * (e.g. `gamelogd://settings/connected?sync=...`) — intercepted here instead of
   * letting the WebView try (and fail) to actually load an unknown scheme. */
  returnUrlPrefix: string;
  onRedirect: (url: string) => void;
  onClose: () => void;
}

// An external OS browser (Custom Tabs/openAuthSessionAsync) turned out not to work for
// this app's Steam/Xbox OAuth under Expo Go on Android — it opened as a fully separate
// task from the app (confirmed by the user: three distinct cards in the recent-apps
// switcher, not one), so the backend's final `gamelogd://...` redirect had no reliable
// way back to this specific running app. An in-app WebView, part of this screen's own
// view tree, sidesteps that entirely.
//
// Two independent hooks watch for the redirect rather than relying on just one:
// `onShouldStartLoadWithRequest` is the "proper" interception point (and the only one
// that can actually cancel the navigation before the WebView tries, and fails, to load
// an unknown `gamelogd://` scheme), but Android's WebView bridges that callback
// asynchronously, and in practice it did not fire for this specific redirect — Steam's
// OpenID flow reaches it via a server-side 302 after a POST, not a user tap, and that
// combination is a known rough edge for RN WebView's Android implementation.
// `onNavigationStateChange` is far more bluntly reliable (it fires on effectively every
// navigation/state update, including ones the WebView ultimately can't load), so it
// catches the same redirect as a fallback. `handledRef` guards against both firing for
// the same redirect and double-processing it.
export default function OAuthWebViewModal({ visible, url, returnUrlPrefix, onRedirect, onClose }: OAuthWebViewModalProps) {
  const handledRef = useRef(false);

  useEffect(() => {
    handledRef.current = false;
  }, [url]);

  if (!url) return null;

  const maybeHandle = (candidateUrl: string) => {
    if (handledRef.current) return;
    if (candidateUrl.startsWith(returnUrlPrefix)) {
      handledRef.current = true;
      onRedirect(candidateUrl);
    }
  };

  const handleShouldStart = (request: ShouldStartLoadRequest) => {
    if (request.url.startsWith(returnUrlPrefix)) {
      maybeHandle(request.url);
      return false;
    }
    return true;
  };

  const handleNavStateChange = (navState: WebViewNavigation) => {
    maybeHandle(navState.url);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-white">
        <View className="flex-row items-center justify-end border-b border-zinc-200 bg-zinc-50 px-4 py-3 pt-14">
          <Pressable onPress={onClose} hitSlop={8} className="rounded-full p-1">
            <X size={22} color="#18181b" />
          </Pressable>
        </View>
        <WebView
          source={{ uri: url }}
          onShouldStartLoadWithRequest={handleShouldStart}
          onNavigationStateChange={handleNavStateChange}
          startInLoadingState
        />
      </View>
    </Modal>
  );
}
